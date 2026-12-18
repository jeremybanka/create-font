import type {
	AxisId,
	EditorFontSource,
	GlyphId,
	MasterId,
} from "@create-font/states"
import { describe, expect, it } from "vite-plus/test"

import {
	aGlyphId,
	blackMasterId,
	makeDemoFont,
	notdefGlyphId,
	oGlyphId,
	razorMasterId,
	weightAxisId,
} from "../src/demo-font.ts"
import {
	deriveOneSidedSoftHandles,
	previewHandleDrag,
	toggledNodeMode,
} from "../src/curve-editing.ts"
import {
	createEditorWorkspace,
	type EditorWorkspace,
} from "../src/editor-workspace.ts"
import {
	combinedEditorPathPreview,
	editorContourPaintPaths,
	contourEndpointNormal,
	contourStartDirection,
	contourToPath,
	editorSegmentCubic,
	editorContourToPath,
	nearestEditorSegment,
	resolveVariableGlyph,
} from "../src/geometry.ts"
import { layoutTextRun, nearestCaretIndex } from "../src/text-layout.ts"
import {
	canStartBoxSelectionOn,
	boundsOfControls,
	contourSelectionTargets,
	controlsInsideBounds,
	nearestAxisAlignment,
	resolveSelectionControls,
	rotateSelectionControls,
	scaleSelectionControls,
	selectionForRigidTranslation,
	selectionOriginPosition,
	selectionScaleForDimension,
	translateSelectionControls,
} from "../src/outline-selection.ts"
import {
	projectSelectionTransformPreview,
	resolveTangentSlide,
	selectedTangentSlideConstraint,
} from "../src/select-editing.ts"

function previewGlyph(workspace: EditorWorkspace, index: number) {
	const item = workspace.font.silo.getState(workspace.ui.previewRun)[index]
	return item?.kind === "glyph" ? item.glyph : null
}

function faviconPreview(workspace: EditorWorkspace) {
	return workspace.font.silo.getState(workspace.ui.faviconPreview)
}

const middleMasterId = "master:middle" as const

function makeThreeMasterFont(): EditorFontSource {
	const source = makeDemoFont()
	const defaultMaster = source.masters.find(
		(master) => master.id === razorMasterId,
	)
	const blackMaster = source.masters.find(
		(master) => master.id === blackMasterId,
	)
	if (defaultMaster === undefined || blackMaster === undefined)
		throw new Error("Fixture masters are missing.")
	return {
		...source,
		masters: [
			defaultMaster,
			{
				id: middleMasterId,
				kind: "source",
				name: "Middle",
				location: { [weightAxisId]: 500 },
				support: { kind: "non-intermediate" },
			},
			blackMaster,
		],
		glyphs: source.glyphs.map((glyph) => {
			const defaultLayer = glyph.layers.find(
				(layer) => layer.masterId === razorMasterId,
			)
			const blackLayer = glyph.layers.find(
				(layer) => layer.masterId === blackMasterId,
			)
			if (defaultLayer === undefined || blackLayer === undefined)
				throw new Error("Fixture glyph layers are missing.")
			return {
				...glyph,
				layers: [
					defaultLayer,
					{ ...structuredClone(blackLayer), masterId: middleMasterId },
					blackLayer,
				],
			}
		}),
	}
}

function makeOneMasterFont(): EditorFontSource {
	const source = makeDemoFont()
	return {
		...source,
		masters: source.masters.filter((master) => master.id === razorMasterId),
		glyphs: source.glyphs.map((glyph) => ({
			...glyph,
			layers: glyph.layers.filter((layer) => layer.masterId === razorMasterId),
		})),
	}
}

function makeDisjointReplacementFont(): EditorFontSource {
	const source = makeDemoFont()
	const masterIdByOld = new Map<MasterId, MasterId>(
		source.masters.map((master, index) => [
			master.id,
			`master:replacement-${index}` as MasterId,
		]),
	)
	const glyphIdByOld = new Map<GlyphId, GlyphId>(
		source.glyphs.map((glyph, index) => [
			glyph.id,
			`glyph:replacement-${index}` as GlyphId,
		]),
	)
	const replacementDefaultMasterId = masterIdByOld.get(source.defaultMasterId)
	const replacementWidthAxisId = "axis:replacement-width" as AxisId
	if (replacementDefaultMasterId === undefined) {
		throw new Error("Fixture default master is missing.")
	}
	return {
		...source,
		axes: [
			...source.axes.map((axis) => ({
				...axis,
				min: 400,
				default: 500,
				max: 600,
			})),
			{
				id: replacementWidthAxisId,
				tag: "wdth",
				name: "Width",
				min: 50,
				default: 100,
				max: 200,
			},
		],
		defaultMasterId: replacementDefaultMasterId,
		masters: source.masters.map((master) => {
			const id = masterIdByOld.get(master.id)
			if (id === undefined)
				throw new Error("Fixture master mapping is missing.")
			return master.kind === "default"
				? { ...master, id }
				: {
						...master,
						id,
						location: {
							[weightAxisId]: 600,
							[replacementWidthAxisId]: 100,
						},
					}
		}),
		instances: source.instances.map((instance) => ({
			...instance,
			coordinates: {
				[weightAxisId]: 500,
				[replacementWidthAxisId]: 100,
			},
		})),
		glyphs: source.glyphs.map((glyph) => {
			const id = glyphIdByOld.get(glyph.id)
			if (id === undefined) throw new Error("Fixture glyph mapping is missing.")
			return {
				...glyph,
				id,
				layers: glyph.layers.map((layer) => {
					const masterId = masterIdByOld.get(layer.masterId)
					if (masterId === undefined) {
						throw new Error("Fixture layer master mapping is missing.")
					}
					return { ...layer, masterId }
				}),
			}
		}),
		cmap: source.cmap.map((entry) => {
			const glyphId = glyphIdByOld.get(entry.glyphId)
			if (glyphId === undefined)
				throw new Error("Fixture cmap mapping is missing.")
			return { ...entry, glyphId }
		}),
		kerning: (source.kerning ?? []).map((pair) => {
			const remap = (side: typeof pair.left) =>
				side.startsWith("@") ? side : glyphIdByOld.get(side as GlyphId)
			const left = remap(pair.left)
			const right = remap(pair.right)
			if (left === undefined || right === undefined) {
				throw new Error("Fixture kerning mapping is missing.")
			}
			return { ...pair, left, right }
		}),
	}
}

describe("editor anchors", () => {
	it("shows the active glyph's own and propagated anchors", () => {
		const base = makeDemoFont()
		const source = {
			...base,
			glyphs: base.glyphs.map((glyph) =>
				glyph.id === oGlyphId
					? {
							...glyph,
							layers: glyph.layers.map((layer) => ({
								...layer,
								anchors: [
									{
										id: `anchor:O:${layer.masterId}`,
										name: "top",
										x: 300,
										y: 700,
									},
								],
							})),
						}
					: glyph.id === aGlyphId
						? {
								...glyph,
								layers: glyph.layers.map((layer) => ({
									...layer,
									components: [
										{
											id: `component:A:${layer.masterId}`,
											glyphId: oGlyphId,
											x: 20,
											y: 0,
										},
									],
									anchors: [
										{
											id: `anchor:A:${layer.masterId}`,
											name: "bottom",
											x: 250,
											y: 0,
										},
									],
								})),
							}
						: glyph,
			),
		} as typeof base
		const workspace = createEditorWorkspace(source)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			aGlyphId,
		)
		expect(workspace.font.silo.getState(workspace.ui.activeAnchors)).toEqual([
			{ name: "bottom", x: 250, y: 0, propagated: false },
			{ name: "top", x: 320, y: 700, propagated: true },
		])
	})
})

describe("component slant guides", () => {
	it("shows transformed references only when enabled and leaves the source intact", () => {
		const font = makeDemoFont()
		const workspace = createEditorWorkspace({
			...font,
			glyphs: font.glyphs.map((g) =>
				g.id !== aGlyphId
					? g
					: {
							...g,
							layers: g.layers.map((l) => ({
								...l,
								contours: [],
								components: [
									{
										id: `component:A:${l.masterId}` as const,
										glyphId: oGlyphId,
										x: 30,
										y: 250,
										scaleX: 0.5,
									},
								],
							})),
						},
			),
		})
		const { silo, selectors } = workspace.font
		const masterId = silo.getState(workspace.ui.activeMasterId)
		const base = silo.getState(selectors.glyphLayer, [masterId, oGlyphId])
		if (!base.ok) throw new Error("Missing O layer")
		const source = silo.getState(selectors.editorSource)
		expect(silo.getState(workspace.ui.slantComponents)).toEqual([])
		workspace.actions.toggleVisualDebug("slant-guides")
		const [component] = silo.getState(workspace.ui.slantComponents)
		expect(component?.path).toContain("M ")
		expect(component?.points.map((p) => [p.x, p.y])).toEqual(
			base.value.contours
				.flat()
				.filter((p) => p.onCurve)
				.map((p) => [p.x * 0.5 + 30, p.y + 250]),
		)
		expect(silo.getState(selectors.editorSource)).toBe(source)
	})
})

describe("editor workspace", () => {
	it("commits coordinated UI transition facts to their final values", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.activeTool, "pen")
		workspace.font.silo.setState(workspace.ui.editingTextIndex, 3)

		workspace.actions.selectGlyph(oGlyphId)

		expect([
			workspace.font.silo.getState(workspace.ui.selectedGlyphId),
			workspace.font.silo.getState(workspace.ui.activeTool),
			workspace.font.silo.getState(workspace.ui.editingTextIndex),
		]).toEqual([oGlyphId, "select", null])
	})

	it("commits master, comparison, and preview location together", () => {
		const workspace = createEditorWorkspace()

		workspace.actions.selectMaster(blackMasterId)

		expect(workspace.font.silo.getState(workspace.ui.activeMasterId)).toBe(
			blackMasterId,
		)
		expect(workspace.font.silo.getState(workspace.ui.comparisonMasterId)).toBe(
			razorMasterId,
		)
		expect(
			workspace.font.silo.getState(workspace.ui.previewLocation)[weightAxisId],
		).toBe(900)
	})

	it("atomically reconciles disjoint source ids, masters, and axis ranges", () => {
		const workspace = createEditorWorkspace()
		const replacement = makeDisjointReplacementFont()
		const replacementComparisonMasterId = replacement.masters.find(
			(master) => master.id !== replacement.defaultMasterId,
		)?.id
		const replacementWidthAxisId = replacement.axes.find(
			(axis) => axis.tag === "wdth",
		)?.id
		if (
			replacementComparisonMasterId === undefined ||
			replacementWidthAxisId === undefined
		) {
			throw new Error("Replacement fixture is incomplete.")
		}
		workspace.actions.selectGlyph(oGlyphId)
		workspace.actions.selectMaster(blackMasterId)
		workspace.actions.setPreviewCoordinate(weightAxisId, 900)
		workspace.font.silo.setState(workspace.ui.activeTool, "pen")
		workspace.font.silo.setState(workspace.ui.editingTextIndex, 2)
		const point = workspace.font.read
			.editorGlyphSource(oGlyphId)
			?.layers.find((layer) => layer.masterId === blackMasterId)?.contours[0]
			?.points[0]
		if (point === undefined) throw new Error("Fixture point is missing.")
		const removedGlyphTimeline = workspace.font.silo.findTimeline(
			workspace.font.glyphHistoryTimelines,
			oGlyphId,
		)
		workspace.font.actions.movePoints({
			masterId: blackMasterId,
			glyphId: oGlyphId,
			points: [{ pointId: point.id, x: point.x + 1, y: point.y }],
		})
		workspace.font.actions.setKerningPair({
			left: oGlyphId,
			right: aGlyphId,
			value: -123,
		})
		expect(
			workspace.font.silo.inspectTimeline(
				workspace.font.glyphHistoryTimelines,
				oGlyphId,
			),
		).toEqual({ at: 1, length: 1 })
		expect(
			workspace.font.silo.inspectTimeline(workspace.font.kerningTimeline),
		).toEqual({
			at: 1,
			length: 1,
		})
		const revisionBeforeReplacement = workspace.font.silo.getState(
			workspace.font.atoms.documentRevision,
		)

		const readSnapshot = () => ({
			glyphIds: workspace.font.silo.getState(workspace.font.atoms.glyphIds),
			selectedGlyphId: workspace.font.silo.getState(
				workspace.ui.selectedGlyphId,
			),
			activeMasterId: workspace.font.silo.getState(workspace.ui.activeMasterId),
			comparisonMasterId: workspace.font.silo.getState(
				workspace.ui.comparisonMasterId,
			),
			location: workspace.font.silo.getState(workspace.ui.previewLocation),
			activeTool: workspace.font.silo.getState(workspace.ui.activeTool),
			editingTextIndex: workspace.font.silo.getState(
				workspace.ui.editingTextIndex,
			),
		})
		const revisionSnapshots: Array<{
			readonly revision: number
			readonly snapshot: ReturnType<typeof readSnapshot>
			readonly glyphHistoryPresent: boolean
			readonly kerningHistory: { readonly at: number; readonly length: number }
		}> = []
		const unsubscribeRevision = workspace.font.silo.subscribe(
			workspace.font.atoms.documentRevision,
			() =>
				revisionSnapshots.push({
					revision: workspace.font.silo.getState(
						workspace.font.atoms.documentRevision,
					),
					snapshot: readSnapshot(),
					glyphHistoryPresent: workspace.font.silo.store.timelines.has(
						removedGlyphTimeline.key,
					),
					kerningHistory: workspace.font.silo.inspectTimeline(
						workspace.font.kerningTimeline,
					),
				}),
		)

		workspace.actions.replaceSource(replacement)
		unsubscribeRevision()

		const expected = {
			glyphIds: replacement.glyphs.map((glyph) => glyph.id),
			selectedGlyphId: null,
			activeMasterId: replacement.defaultMasterId,
			comparisonMasterId: replacementComparisonMasterId,
			location: {
				[weightAxisId]: 600,
				[replacementWidthAxisId]: 100,
			},
			activeTool: "select",
			editingTextIndex: null,
		}
		expect(revisionSnapshots).toEqual([
			{
				revision: revisionBeforeReplacement + 1,
				snapshot: expected,
				glyphHistoryPresent: true,
				kerningHistory: { at: 1, length: 1 },
			},
		])
		expect(
			workspace.font.silo.getState(workspace.font.atoms.documentRevision),
		).toBe(revisionBeforeReplacement + 1)
		expect(
			workspace.font.silo.store.timelines.has(removedGlyphTimeline.key),
		).toBe(false)
		expect(
			workspace.font.silo.inspectTimeline(workspace.font.kerningTimeline),
		).toEqual({
			at: 0,
			length: 0,
		})
		expect(readSnapshot()).toEqual(expected)
	})

	it("tombstones preview coordinate atoms for removed source axes", () => {
		const workspace = createEditorWorkspace()
		const source = workspace.font.read.editorSource()
		if (source === null) throw new Error("Fixture source is missing.")
		workspace.actions.setPreviewCoordinate(weightAxisId, 900)
		const replacement: EditorFontSource = {
			...source,
			axes: [],
			masters: source.masters.map((master) =>
				master.kind === "default"
					? master
					: { ...master, location: {}, support: { kind: "non-intermediate" } },
			),
			instances: source.instances.map((instance) => ({
				...instance,
				coordinates: {},
			})),
		}

		workspace.actions.replaceSource(replacement)

		expect(
			workspace.font.silo.getState(
				workspace.ui.previewCoordinate,
				weightAxisId,
			),
		).toBeNull()
		expect(workspace.font.silo.getState(workspace.ui.previewLocation)).toEqual(
			{},
		)
	})

	it("shapes canvas clusters and the live font with the feature layout", () => {
		const source = makeDemoFont()
		const glyphFor = (character: string) => {
			const codePoint = character.codePointAt(0)
			const id = source.cmap.find(
				(entry) => entry.codePoint === codePoint,
			)?.glyphId
			if (id === undefined)
				throw new Error(`Missing ${character} fixture glyph.`)
			return id
		}
		const glyphIds = source.glyphs.map((glyph) => glyph.id)
		const number = (character: string) => glyphIds.indexOf(glyphFor(character))
		const workspace = createEditorWorkspace(source, undefined, {
			glyphIds,
			layout: {
				gsub: {
					lookups: [
						{
							type: "ligature",
							flags: 0,
							ligatures: [
								{
									components: [number("A"), number("O")],
									glyph: number("O"),
								},
							],
						},
					],
					features: [{ tag: "liga", lookups: [0] }],
					languageSystems: [
						{ script: "DFLT", language: "dflt", features: [0] },
					],
				},
			},
		})
		workspace.font.silo.setState(workspace.ui.previewText, "AO")
		const shaped = workspace.font.silo.getState(workspace.ui.previewRun)
		expect(shaped).toHaveLength(1)
		expect(shaped[0]).toMatchObject({
			kind: "glyph",
			glyphId: glyphFor("O"),
			textStart: 0,
			textEnd: 2,
		})
		workspace.font.silo.setState(workspace.ui.caretIndex, 1)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			glyphFor("O"),
		)
		const layout = layoutTextRun(
			shaped,
			source.metrics,
			source.metrics.unitsPerEm,
		)
		const interior = layout.carets.find((caret) => caret.textIndex === 1)
		expect(interior).toBeDefined()
		expect(interior?.x).toBeGreaterThan(layout.carets[0]?.x ?? -1)
		expect(interior?.x).toBeLessThan(layout.carets.at(-1)?.x ?? Infinity)
		const compilation = workspace.font.read.compilation()
		expect(compilation.ok).toBe(true)
		if (compilation.ok) {
			// The live font carries the layout in compiled glyph numbers.
			expect(compilation.font.layout?.gsub?.lookups).toEqual([
				{
					type: "ligature",
					flags: 0,
					ligatures: [{ components: [1, 2], glyph: 2 }],
				},
			])
		}
		workspace.actions.toggleFontFeatures()
		expect(workspace.font.silo.getState(workspace.ui.previewRun)).toHaveLength(
			2,
		)
	})
	it("shares proportional scaling preference across editor lifecycle actions", () => {
		const workspace = createEditorWorkspace()
		expect(
			workspace.font.silo.getState(workspace.ui.constrainProportions),
		).toBe(false)

		workspace.actions.toggleConstrainProportions()
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		workspace.actions.exitGlyphEdit()

		expect(
			workspace.font.silo.getState(workspace.ui.constrainProportions),
		).toBe(true)
		workspace.actions.toggleConstrainProportions()
		expect(
			workspace.font.silo.getState(workspace.ui.constrainProportions),
		).toBe(false)
	})

	it("keeps visual debug state across editor lifecycle actions", () => {
		const workspace = createEditorWorkspace()
		expect(workspace.font.silo.getState(workspace.ui.visualDebug)).toEqual({
			"hit-targets": false,
			"pixel-preview": false,
			"slant-guides": false,
			compatibility: false,
		})

		workspace.actions.toggleVisualDebug("hit-targets")
		workspace.actions.toggleVisualDebug("pixel-preview")
		workspace.actions.toggleVisualDebug("slant-guides")
		workspace.font.silo.setState(workspace.ui.pixelPpem, 24)
		workspace.font.silo.setState(workspace.ui.pixelOffset, 0.5)
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		workspace.actions.exitGlyphEdit()

		expect(workspace.font.silo.getState(workspace.ui.pixelPpem)).toBe(24)
		expect(workspace.font.silo.getState(workspace.ui.pixelOffset)).toBe(0.5)
		expect(workspace.font.silo.getState(workspace.ui.visualDebug)).toEqual({
			"hit-targets": true,
			"pixel-preview": true,
			"slant-guides": true,
			compatibility: false,
		})
	})

	it("keeps compatibility overlay offsets in shared workspace state", () => {
		const workspace = createEditorWorkspace()
		expect(
			workspace.font.silo.getState(workspace.ui.compatibilityGhostOffset),
		).toEqual({
			x: -12,
			y: 12,
		})

		workspace.font.silo.setState(workspace.ui.compatibilityGhostOffset, {
			x: 24,
			y: -8,
		})
		workspace.actions.enterGlyphEdit(0, oGlyphId)

		expect(
			workspace.font.silo.getState(workspace.ui.compatibilityGhostOffset),
		).toEqual({
			x: 24,
			y: -8,
		})
	})

	it("chooses a distinct comparison master and clears layer-local selection when switching", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		const pointId = workspace.font.silo.getState(workspace.ui.activeLayer)
			?.contours[0]?.nodes[0]?.pointId
		if (pointId === undefined) throw new Error("Fixture point is missing.")
		workspace.font.silo.setState(
			workspace.ui.selection,
			Object.freeze([{ kind: "node", pointId }]),
		)

		workspace.actions.selectMaster(blackMasterId)

		expect(workspace.font.silo.getState(workspace.ui.activeMasterId)).toBe(
			blackMasterId,
		)
		expect(workspace.font.silo.getState(workspace.ui.comparisonMasterId)).toBe(
			razorMasterId,
		)
		expect(workspace.font.silo.getState(workspace.ui.selection)).toEqual([])
	})

	it("cycles through ordered masters in both directions and wraps", () => {
		const workspace = createEditorWorkspace(makeThreeMasterFont())
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		workspace.actions.selectTool("pen")
		const pointId = workspace.font.silo.getState(workspace.ui.activeLayer)
			?.contours[0]?.nodes[0]?.pointId
		if (pointId === undefined) throw new Error("Fixture point is missing.")
		workspace.font.silo.setState(workspace.ui.selection, [
			{ kind: "node", pointId },
		])

		workspace.actions.selectNextMaster()
		expect(workspace.font.silo.getState(workspace.ui.activeMasterId)).toBe(
			middleMasterId,
		)
		expect(workspace.font.silo.getState(workspace.ui.previewLocation)).toEqual({
			[weightAxisId]: 500,
		})
		expect(workspace.font.silo.getState(workspace.ui.selection)).toEqual([])
		expect(workspace.font.silo.getState(workspace.ui.comparisonMasterId)).toBe(
			razorMasterId,
		)

		workspace.actions.selectNextMaster()
		expect(workspace.font.silo.getState(workspace.ui.activeMasterId)).toBe(
			blackMasterId,
		)
		workspace.actions.selectNextMaster()
		expect(workspace.font.silo.getState(workspace.ui.activeMasterId)).toBe(
			razorMasterId,
		)
		expect(workspace.font.silo.getState(workspace.ui.previewLocation)).toEqual({
			[weightAxisId]: 100,
		})

		workspace.actions.selectPreviousMaster()
		expect(workspace.font.silo.getState(workspace.ui.activeMasterId)).toBe(
			blackMasterId,
		)
		workspace.actions.selectPreviousMaster()
		expect(workspace.font.silo.getState(workspace.ui.activeMasterId)).toBe(
			middleMasterId,
		)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			oGlyphId,
		)
		expect(workspace.font.silo.getState(workspace.ui.editingTextIndex)).toBe(0)
		expect(workspace.font.silo.getState(workspace.ui.activeTool)).toBe("pen")
		expect(
			workspace.font.silo.getState(workspace.ui.comparisonMasterId),
		).not.toBe(middleMasterId)
	})

	it("reads current master order after replacing the source", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.replaceSource(makeThreeMasterFont())

		workspace.actions.selectNextMaster()

		expect(workspace.font.silo.getState(workspace.ui.activeMasterId)).toBe(
			middleMasterId,
		)
	})

	it("restores an externally replaced glyph while it is being edited", () => {
		const workspace = createEditorWorkspace()
		const originalSource = workspace.font.read.editorSource()
		if (originalSource === null) throw new Error("Fixture source is missing.")
		const restoredSource = structuredClone(originalSource)
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		const originalLayer = workspace.font.silo.getState(workspace.ui.activeLayer)
		const deletedContour = originalLayer?.contours[0]
		if (originalLayer === null || originalLayer === undefined) {
			throw new Error("Fixture layer is missing.")
		}
		if (deletedContour === undefined) {
			throw new Error("Fixture contour is missing.")
		}

		workspace.font.actions.deleteSelection({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			pointIds: deletedContour.nodes.map((node) => node.pointId),
			handles: [],
		})
		expect(
			workspace.font.silo.getState(workspace.ui.activeLayer)?.contours,
		).toHaveLength(originalLayer.contours.length - 1)

		workspace.actions.replaceSource(restoredSource)

		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			oGlyphId,
		)
		expect(
			workspace.font.silo.getState(workspace.ui.activeLayer)?.contours,
		).toEqual(originalLayer.contours)
		expect(previewGlyph(workspace, 0)?.contours).toHaveLength(
			originalLayer.contours.length,
		)
	})

	it("leaves editor state untouched when cycling a one-master font", () => {
		const workspace = createEditorWorkspace(makeOneMasterFont())
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		workspace.actions.selectTool("pen")
		const pointId = workspace.font.silo.getState(workspace.ui.activeLayer)
			?.contours[0]?.nodes[0]?.pointId
		if (pointId === undefined) throw new Error("Fixture point is missing.")
		const selection = Object.freeze([{ kind: "node" as const, pointId }])
		workspace.font.silo.setState(workspace.ui.selection, selection)

		workspace.actions.selectNextMaster()
		workspace.actions.selectPreviousMaster()

		expect(workspace.font.silo.getState(workspace.ui.activeMasterId)).toBe(
			razorMasterId,
		)
		expect(workspace.font.silo.getState(workspace.ui.selection)).toBe(selection)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			oGlyphId,
		)
		expect(workspace.font.silo.getState(workspace.ui.editingTextIndex)).toBe(0)
		expect(workspace.font.silo.getState(workspace.ui.activeTool)).toBe("pen")
	})

	it("loads a compiled demo font with a variable A", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "A")

		expect(workspace.font.read.compilation().stage).toBe("compiled")
		expect(previewGlyph(workspace, 0)?.contours).toHaveLength(2)
		expect(previewGlyph(workspace, 0)?.contours[0]).toHaveLength(8)
		expect(previewGlyph(workspace, 0)?.contours[1]).toHaveLength(3)
	})

	it("evaluates the geometric O between the Razor and Black masters", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "O")

		workspace.actions.setPreviewCoordinate(weightAxisId, 100)
		const razor = previewGlyph(workspace, 0)
		workspace.actions.setPreviewCoordinate(weightAxisId, 500)
		const middle = previewGlyph(workspace, 0)
		workspace.actions.setPreviewCoordinate(weightAxisId, 900)
		const black = previewGlyph(workspace, 0)

		expect(razor?.contours[1]?.[0]?.y).toBe(752)
		expect(middle?.contours[1]?.[0]?.y).toBe(600)
		expect(black?.contours[1]?.[0]?.y).toBe(448)
		expect(black?.contours[0]?.[0]?.y).toBe(820)
	})

	it("maps A and O through cmap and every unsupported character to .notdef", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "AOX")
		const run = workspace.font.silo.getState(workspace.ui.previewRun)

		expect(
			run.flatMap((item) => (item.kind === "glyph" ? [item.glyphId] : [])),
		).toEqual([aGlyphId, oGlyphId, notdefGlyphId])
	})

	it("keeps authoring paint and metrics available when open contours block projection", () => {
		const source = makeDemoFont()
		const workspace = createEditorWorkspace({
			...source,
			glyphs: source.glyphs.map((glyph) =>
				glyph.id === oGlyphId
					? {
							...glyph,
							layers: glyph.layers.map((layer) => ({
								...layer,
								contours: layer.contours.map((contour, index) =>
									index === 0 ? { ...contour, closed: false } : contour,
								),
							})),
						}
					: glyph,
			),
		})
		workspace.font.silo.setState(workspace.ui.previewText, "O")
		const item = workspace.font.silo.getState(workspace.ui.previewRun)[0]
		if (item?.kind !== "glyph") throw new Error("Missing typing preview item.")

		expect(item.glyph).toBeNull()
		expect(item.sourcePreview?.path).not.toContain("M 500 820")
		expect(item.sourcePreview?.openPath).toContain("M 500 820")
		expect(
			layoutTextRun(
				[item],
				workspace.document.metrics,
				workspace.document.metrics.unitsPerEm,
			).glyphs[0]?.advance,
		).toBe(item.sourcePreview?.advanceWidth)
	})

	it("starts without an explicit glyph selection and derives typing focus from the caret", () => {
		const workspace = createEditorWorkspace()
		expect(
			workspace.font.silo.getState(workspace.ui.selectedGlyphId),
		).toBeNull()
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			aGlyphId,
		)

		workspace.font.silo.setState(workspace.ui.previewText, "A\nO")
		workspace.font.silo.setState(workspace.ui.caretIndex, 1)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			oGlyphId,
		)
		workspace.font.silo.setState(workspace.ui.caretIndex, 3)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBeNull()
		expect(workspace.font.silo.getState(workspace.ui.activeLayer)).toBeNull()
	})

	it("uses fallback glyphs as typing focus without manufacturing an O", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "X")
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			notdefGlyphId,
		)
		workspace.font.silo.setState(workspace.ui.caretIndex, 1)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBeNull()
	})

	it("keeps outline-edit focus explicit and recomputes typing focus on exit", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "AO")
		workspace.font.silo.setState(workspace.ui.caretIndex, 0)
		workspace.actions.enterGlyphEdit(1, oGlyphId)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			oGlyphId,
		)

		workspace.actions.exitGlyphEdit()
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			aGlyphId,
		)
	})

	it("clears an explicit selection when source replacement removes it", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.selectGlyph(oGlyphId)
		workspace.actions.navigate("/glyphs")
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			oGlyphId,
		)
		const source = workspace.font.read.editorSource()
		if (source === null) throw new Error("Missing editor source.")
		workspace.actions.replaceSource({
			...source,
			glyphs: source.glyphs.filter((glyph) => glyph.id !== oGlyphId),
			cmap: source.cmap.filter((entry) => entry.glyphId !== oGlyphId),
		})
		expect(
			workspace.font.silo.getState(workspace.ui.selectedGlyphId),
		).toBeNull()
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBeNull()
	})

	it("adds unique named glyphs and maps single characters", () => {
		const workspace = createEditorWorkspace()
		const added = workspace.actions.addGlyphs(["B", "C", "B", "Aacute"])
		const source = workspace.font.read.editorSource()

		expect(added).toEqual(["glyph:B", "glyph:C", "glyph:Aacute"])
		expect(source?.glyphs.map((glyph) => glyph.name)).toEqual([
			".notdef",
			"A",
			"O",
			"B",
			"C",
			"Aacute",
		])
		expect(source?.cmap).toContainEqual({
			codePoint: "B".codePointAt(0),
			glyphId: "glyph:B",
		})
		expect(source?.cmap.some((entry) => entry.glyphId === "glyph:Aacute")).toBe(
			false,
		)
		expect(workspace.font.silo.getState(workspace.ui.selectedGlyphId)).toBe(
			"glyph:Aacute",
		)

		workspace.font.silo.setState(workspace.ui.previewText, "B")
		const item = workspace.font.silo.getState(workspace.ui.previewRun)[0]
		expect(item?.kind === "glyph" ? item.glyphId : null).toBe("glyph:B")
	})

	it("lays out explicit line breaks and caret stops in one canvas", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "O\nO")
		const run = workspace.font.silo.getState(workspace.ui.previewRun)
		const layout = layoutTextRun(
			run,
			workspace.document.metrics,
			workspace.document.metrics.unitsPerEm,
		)

		expect(run.map((item) => item.kind)).toEqual([
			"glyph",
			"line-break",
			"glyph",
		])
		expect(layout.glyphs[1]?.x).toBe(0)
		expect(layout.glyphs[1]?.baseline).toBeGreaterThan(
			layout.glyphs[0]?.baseline ?? 0,
		)
		expect(layout.carets.find((caret) => caret.textIndex === 2)?.x).toBe(0)
		expect(
			nearestCaretIndex(layout.carets, 0, layout.glyphs[1]?.baseline ?? 0),
		).toBe(2)
	})

	it("persists, lays out, removes, and undoes caret-pair kerning", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "AO")
		workspace.font.silo.setState(workspace.ui.caretIndex, 1)
		expect(
			workspace.font.silo.getState(workspace.ui.activeKerningPair),
		).toMatchObject({
			left: aGlyphId,
			right: oGlyphId,
			value: null,
		})
		workspace.font.silo.setState(workspace.ui.textSelectionCollapsed, false)
		expect(
			workspace.font.silo.getState(workspace.ui.activeKerningPair),
		).toBeNull()
		workspace.actions.setActiveKerning(-40)
		expect(workspace.font.read.editorSource()?.kerning).toBeUndefined()
		workspace.font.silo.setState(workspace.ui.textSelectionCollapsed, true)

		workspace.actions.setActiveKerning(-80)
		const run = workspace.font.silo.getState(workspace.ui.previewRun)
		const layout = layoutTextRun(
			run,
			workspace.document.metrics,
			workspace.document.metrics.unitsPerEm,
		)
		expect(run[1]).toMatchObject({ kind: "glyph", kerningBefore: -80 })
		expect(layout.glyphs[1]?.x).toBe((layout.glyphs[0]?.advance ?? 0) - 80)
		expect(workspace.font.read.editorSource()?.kerning).toEqual([
			{ left: aGlyphId, right: oGlyphId, value: -80 },
		])
		expect(workspace.font.read.compilation().ok).toBe(true)

		workspace.actions.setActiveKerning(null)
		expect(workspace.font.read.editorSource()?.kerning).toBeUndefined()
		workspace.font.actions.undoKerning()
		expect(workspace.font.read.editorSource()?.kerning?.[0]?.value).toBe(-80)
	})

	it("edits group kerning at the active master", () => {
		const base = makeDemoFont()
		const workspace = createEditorWorkspace({
			...base,
			glyphs: base.glyphs.map((glyph) =>
				glyph.id === aGlyphId
					? { ...glyph, kerningGroups: { right: "A" } }
					: glyph.id === oGlyphId
						? { ...glyph, kerningGroups: { left: "O" } }
						: glyph,
			),
			kerning: [
				{
					left: "@A",
					right: "@O",
					values: { [razorMasterId]: -40, [blackMasterId]: -100 },
				},
			],
		})
		workspace.font.silo.setState(workspace.ui.previewText, "AO")
		workspace.font.silo.setState(workspace.ui.caretIndex, 1)
		expect(
			workspace.font.silo.getState(workspace.ui.activeKerningPair),
		).toMatchObject({ value: -40, sides: ["@A", "@O"], explicit: true })
		expect(
			workspace.font.silo.getState(workspace.ui.previewRun)[1],
		).toMatchObject({ kerningBefore: -40 })

		workspace.font.silo.setState(workspace.ui.activeMasterId, blackMasterId)
		workspace.actions.setActiveKerning(-90)
		expect(workspace.font.read.editorSource()?.kerning).toEqual([
			{
				left: "@A",
				right: "@O",
				values: { [razorMasterId]: -40, [blackMasterId]: -90 },
			},
		])
		workspace.actions.setActiveKerning(null)
		expect(workspace.font.read.editorSource()?.kerning).toEqual([
			{ left: "@A", right: "@O", values: { [razorMasterId]: -40 } },
		])
	})

	it("ignores the caret kerning pair while editing a glyph", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "AO")
		workspace.font.silo.setState(workspace.ui.caretIndex, 1)
		expect(
			workspace.font.silo.getState(workspace.ui.activeKerningPair),
		).toMatchObject({
			left: aGlyphId,
			right: oGlyphId,
		})

		workspace.actions.enterGlyphEdit(0, aGlyphId)
		expect(
			workspace.font.silo.getState(workspace.ui.activeKerningPair),
		).toBeNull()

		workspace.actions.exitGlyphEdit()
		expect(
			workspace.font.silo.getState(workspace.ui.activeKerningPair),
		).toMatchObject({
			left: aGlyphId,
			right: oGlyphId,
		})
	})

	it("enters, switches, and exits outline editing occurrences", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.enterGlyphEdit(0, oGlyphId)

		expect(workspace.font.silo.getState(workspace.ui.editingTextIndex)).toBe(0)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			oGlyphId,
		)

		workspace.actions.enterGlyphEdit(1, notdefGlyphId)
		expect(workspace.font.silo.getState(workspace.ui.editingTextIndex)).toBe(1)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			notdefGlyphId,
		)

		workspace.actions.exitGlyphEdit()
		expect(
			workspace.font.silo.getState(workspace.ui.editingTextIndex),
		).toBeNull()
	})

	it("shares master edits with the variable typing preview and undo history", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "O")
		const source = workspace.font.read.editorSource()
		const innerTop = source?.glyphs
			.find((glyph) => glyph.id === oGlyphId)
			?.layers.find((layer) => layer.masterId === blackMasterId)?.contours[1]
			?.points[0]?.id
		expect(innerTop).toBeDefined()
		if (innerTop === undefined) return

		workspace.actions.setPreviewCoordinate(weightAxisId, 900)
		workspace.font.actions.movePoints({
			masterId: blackMasterId,
			glyphId: oGlyphId,
			points: [{ pointId: innerTop, x: 500, y: 420 }],
		})
		expect(previewGlyph(workspace, 0)?.contours[1]?.[0]?.y).toBe(420)

		workspace.font.undo(oGlyphId)
		expect(previewGlyph(workspace, 0)?.contours[1]?.[0]?.y).toBe(448)
	})

	it("derives active-layer bounds and right side bearing after edits", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		workspace.font.silo.setState(workspace.ui.activeMasterId, razorMasterId)
		const before = workspace.font.silo.getState(workspace.ui.activeLayer)
		if (before === null) throw new Error("Missing active fixture layer.")
		expect(before.outlineWidth).toBe(before.xMax - before.xMin)
		expect(before.rightSideBearing).toBe(
			before.advanceWidth - before.leftSideBearing - before.outlineWidth,
		)

		workspace.font.actions.setHorizontalMetrics({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			advanceWidth: before.advanceWidth + 25,
		})
		const afterWidth = workspace.font.silo.getState(workspace.ui.activeLayer)
		expect(afterWidth?.rightSideBearing).toBe(before.rightSideBearing + 25)

		const firstPoint = before.contours[0]?.nodes[0]
		if (firstPoint === undefined) throw new Error("Missing fixture point.")
		workspace.font.actions.movePoints({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			points: [
				{ pointId: firstPoint.pointId, x: firstPoint.x - 20, y: firstPoint.y },
			],
		})
		const afterMove = workspace.font.silo.getState(workspace.ui.activeLayer)
		expect(afterMove?.outlineWidth).toBeGreaterThanOrEqual(before.outlineWidth)
		expect(afterMove?.rightSideBearing).toBe(
			(afterMove?.advanceWidth ?? 0) -
				(afterMove?.leftSideBearing ?? 0) -
				(afterMove?.outlineWidth ?? 0),
		)
	})

	it("uses zero outline width when deriving empty-glyph bearings", () => {
		const workspace = createEditorWorkspace()
		const [emptyGlyphId] = workspace.actions.addGlyphs(["empty-bearing-test"])
		if (emptyGlyphId === undefined) throw new Error("Glyph was not added.")
		workspace.actions.enterGlyphEdit(0, emptyGlyphId)
		const layer = workspace.font.silo.getState(workspace.ui.activeLayer)
		expect(layer).toMatchObject({
			glyphId: emptyGlyphId,
			xMin: 0,
			xMax: 0,
			outlineWidth: 0,
		})
		expect(layer?.rightSideBearing).toBe(
			(layer?.advanceWidth ?? 0) - (layer?.leftSideBearing ?? 0),
		)
	})

	it("does not invalidate an O preview when an unrelated glyph changes", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.previewText, "O")
		const before = workspace.font.silo.getState(workspace.ui.previewRun)
		const layerBefore = workspace.font.silo.getState(workspace.ui.activeLayer)
		const notdefPoint = workspace.document.glyphs
			.find((glyph) => glyph.id === notdefGlyphId)
			?.layers.find((layer) => layer.masterId === blackMasterId)?.contours[0]
			?.points[0]?.id
		expect(notdefPoint).toBeDefined()
		if (notdefPoint === undefined) return

		workspace.font.actions.movePoints({
			masterId: blackMasterId,
			glyphId: notdefGlyphId,
			points: [{ pointId: notdefPoint, x: 500, y: 800 }],
		})

		expect(workspace.font.silo.getState(workspace.ui.previewRun)).toBe(before)
		expect(workspace.font.silo.getState(workspace.ui.activeLayer)).toBe(
			layerBefore,
		)
	})

	it("reacts the favicon path and crop to live outline, cmap, and default-master changes", () => {
		const fixture = makeDemoFont()
		const source = {
			...fixture,
			cmap: [...fixture.cmap, { codePoint: 0x61, glyphId: oGlyphId }],
		}
		const workspace = createEditorWorkspace(source)
		const initial = faviconPreview(workspace)
		const oGlyph = workspace.font.read.editorGlyphSource(oGlyphId)
		const rightmostPoint = oGlyph?.layers.find(
			(layer) => layer.masterId === razorMasterId,
		)?.contours[0]?.points[1]
		if (initial === null || rightmostPoint === undefined)
			throw new Error("Missing favicon fixture geometry.")

		workspace.font.actions.movePoints({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			points: [
				{
					pointId: rightmostPoint.id,
					x: rightmostPoint.x + 40,
					y: rightmostPoint.y,
				},
			],
		})
		const outlined = faviconPreview(workspace)
		expect(outlined?.path).not.toBe(initial.path)
		expect(outlined?.viewBox).not.toBe(initial.viewBox)

		const outlinedSource = workspace.font.read.editorSource()
		if (outlinedSource === null) throw new Error("Missing editor source.")
		workspace.actions.replaceSource({
			...outlinedSource,
			cmap: outlinedSource.cmap.map((entry) =>
				entry.codePoint === 0x61 ? { ...entry, glyphId: aGlyphId } : entry,
			),
		})
		const remapped = faviconPreview(workspace)
		expect(remapped?.path).not.toBe(outlined?.path)
		expect(remapped?.viewBox).not.toBe(outlined?.viewBox)

		workspace.actions.replaceSource({
			...source,
			masters: source.masters.map((master) =>
				master.id === razorMasterId
					? {
							id: master.id,
							kind: "source" as const,
							name: master.name,
							location: {},
							support: { kind: "non-intermediate" as const },
						}
					: { id: master.id, kind: "default" as const, name: master.name },
			),
			defaultMasterId: blackMasterId,
		})
		const changedMaster = faviconPreview(workspace)
		expect(changedMaster?.path).not.toBe(initial.path)
	})

	it("caches editor-source projection independently for each glyph", () => {
		const workspace = createEditorWorkspace()
		const aBefore = workspace.font.read.editorGlyphSource(aGlyphId)
		const oBefore = workspace.font.read.editorGlyphSource(oGlyphId)
		const point = oBefore?.layers[0]?.contours[0]?.points[0]
		if (oBefore === null || point === undefined) {
			throw new Error("Missing O fixture point.")
		}

		workspace.font.actions.movePoints({
			masterId: oBefore.layers[0]?.masterId ?? razorMasterId,
			glyphId: oGlyphId,
			points: [{ pointId: point.id, x: point.x + 1, y: point.y }],
		})

		expect(workspace.font.read.editorGlyphSource(aGlyphId)).toBe(aBefore)
		expect(workspace.font.read.editorGlyphSource(oGlyphId)).not.toBe(oBefore)
	})

	it("writes valid closed quadratic SVG paths", () => {
		const workspace = createEditorWorkspace()
		const layer = workspace.font.read.glyphLayer(blackMasterId, oGlyphId)
		expect(layer.ok).toBe(true)
		if (!layer.ok) return
		const path = contourToPath(layer.value.contours[0] ?? [])

		expect(path).toMatch(/^M 500 820/)
		expect(path).toContain("Q 920 820 920 400")
		expect(path).toMatch(/Z$/)
	})

	it("derives contour direction from the first distinct node", () => {
		expect(
			contourStartDirection([
				{ x: 10, y: 20 },
				{ x: 10, y: 20 },
				{ x: 10, y: 30 },
			]),
		).toEqual({ x: 10, y: 20, angle: 90 })
		expect(contourStartDirection([])).toBeNull()
	})

	it("writes node-owned handles as closed cubic paths", () => {
		const path = editorContourToPath([
			{ x: 0, y: 0, outgoing: { x: 20, y: 0 } },
			{ x: 40, y: 40, incoming: { x: 0, y: -20 } },
		])

		expect(path).toBe("M 0 0 C 20 0 40 20 40 40 L 0 0 Z")
		expect(
			contourStartDirection([
				{ x: 10, y: 20, outgoing: { x: -5, y: 5 } },
				{ x: 20, y: 20 },
			]),
		).toEqual({ x: 10, y: 20, angle: 135 })
	})

	it("writes broken editor contours without a closing segment", () => {
		const path = editorContourToPath(
			[
				{ x: 0, y: 0, outgoing: { x: 20, y: 0 } },
				{ x: 40, y: 40, incoming: { x: 0, y: -20 } },
			],
			false,
		)

		expect(path).toBe("M 0 0 C 20 0 40 20 40 40")
	})

	it("derives a deterministic non-destructive overlap preview", () => {
		const contours = [
			{
				closed: true,
				nodes: [
					{ x: 0, y: 0 },
					{ x: 100, y: 0 },
					{ x: 100, y: 100 },
				],
			},
			{
				closed: true,
				nodes: [
					{ x: 50, y: 0 },
					{ x: 150, y: 0 },
					{ x: 150, y: 100 },
				],
			},
		]
		const first = combinedEditorPathPreview(contours)
		const second = combinedEditorPathPreview(contours)
		expect(first).toEqual(second)
		expect(first).toMatchObject({
			fillRule: "nonzero",
			sourceContourCount: 2,
			nonDestructive: true,
		})
		expect(first.path.match(/M /g)).toHaveLength(2)
	})

	it("partitions closed fill paths from open stroke paths", () => {
		const closed = {
			closed: true,
			nodes: [
				{ x: 0, y: 0 },
				{ x: 100, y: 0 },
				{ x: 100, y: 100 },
			],
		}
		const open = {
			closed: false,
			nodes: [
				{ x: 200, y: 0, outgoing: { x: 20, y: 0 } },
				{ x: 240, y: 40, incoming: { x: 0, y: -20 } },
			],
		}

		expect(editorContourPaintPaths([closed, open])).toEqual({
			closedPath: "M 0 0 L 100 0 L 100 100 L 0 0 Z",
			openPath: "M 200 0 C 220 0 240 20 240 40",
			overflowPath: "",
		})
		expect(combinedEditorPathPreview([closed, open]).path).toBe(
			"M 0 0 L 100 0 L 100 100 L 0 0 Z",
		)
	})

	it("keeps open-only and single-node contours out of fill previews", () => {
		const openContours = [
			{
				closed: false,
				nodes: [
					{ x: 0, y: 0 },
					{ x: 80, y: 20 },
				],
			},
			{ closed: false, nodes: [{ x: 100, y: 100 }] },
		]

		expect(combinedEditorPathPreview(openContours).path).toBe("")
		expect(editorContourPaintPaths(openContours)).toEqual({
			closedPath: "",
			openPath: "M 0 0 L 80 20 M 100 100",
			overflowPath: "",
		})
	})

	it("infers same-contour overflow nodes for paint without source metadata", () => {
		const contours = [
			{
				closed: true,
				nodes: [
					{ pointId: "point:a" as const, x: 0, y: 0 },
					{ pointId: "point:overflow-in" as const, x: 120, y: 0 },
					{ pointId: "point:overflow-out" as const, x: 100, y: -20 },
					{ pointId: "point:d" as const, x: 100, y: 100 },
					{ pointId: "point:e" as const, x: 0, y: 100 },
				],
			},
		]
		const before = structuredClone(contours)

		expect(editorContourPaintPaths(contours)).toEqual({
			closedPath: "M 0 0 L 100 0 L 100 100 L 0 100 L 0 0 Z",
			openPath: "",
			overflowPath: "M 100 0 L 120 0 M 120 0 L 100 -20 M 100 -20 L 100 0",
		})
		expect(contours).toEqual(before)
	})

	it("paints separate overlaps without inferring overflow guides", () => {
		const contours = [
			{
				closed: true,
				nodes: [
					{ x: 0, y: 40 },
					{ x: 100, y: 40 },
					{ x: 100, y: 60 },
					{ x: 0, y: 60 },
				],
			},
			{
				closed: true,
				nodes: [
					{ x: 40, y: 0 },
					{ x: 60, y: 0 },
					{ x: 60, y: 100 },
					{ x: 40, y: 100 },
				],
			},
		]
		const forward = editorContourPaintPaths(contours)
		expect(forward.openPath).toBe("")
		expect(forward.overflowPath).toBe("")
		expect(forward.closedPath.match(/M /gu)).toHaveLength(2)
		expect(forward.closedPath.match(/ L /gu)).toHaveLength(8)
	})
	it("derives endpoint markers from the normal to an open path's tangent", () => {
		const contour = [
			{ x: 0, y: 0, outgoing: { x: 20, y: 0 } },
			{ x: 40, y: 40, incoming: { x: 0, y: -20 } },
		]

		expect(contourEndpointNormal(contour, 0, false)).toEqual({ x: 0, y: 1 })
		expect(contourEndpointNormal(contour, 1, false)).toEqual({ x: 1, y: 0 })
		expect(contourEndpointNormal(contour, 0, true)).toBeNull()
	})

	it("falls back to the adjacent segment for a handleless endpoint normal", () => {
		expect(
			contourEndpointNormal(
				[
					{ x: 10, y: 20 },
					{ x: 40, y: 20 },
				],
				0,
				false,
			),
		).toEqual({ x: 0, y: 1 })
	})

	it("box-selects nodes and handle endpoints independently", () => {
		const controls = controlsInsideBounds(
			[
				{
					pointId: "point:test",
					mode: "hard",
					x: 100,
					y: 100,
					incoming: { x: -40, y: 0 },
					outgoing: { x: 40, y: 0 },
				},
			],
			{ minX: 50, minY: 90, maxX: 110, maxY: 110 },
		)

		expect(controls).toEqual([
			{ kind: "node", pointId: "point:test" },
			{ kind: "handle", pointId: "point:test", handle: "incoming" },
		])
	})

	it("resolves, bounds, aligns, translates, and scales mixed controls deterministically", () => {
		const nodes = [
			{
				pointId: "point:first" as const,
				mode: "hard" as const,
				x: 10,
				y: 20,
				outgoing: { x: 12, y: 0 },
			},
			{
				pointId: "point:second" as const,
				mode: "hard" as const,
				x: 12,
				y: 80,
			},
		]
		const selection = [
			{ kind: "handle", pointId: nodes[0]!.pointId, handle: "outgoing" },
			{ kind: "node", pointId: nodes[1]!.pointId },
		] as const
		const controls = resolveSelectionControls(nodes, selection)

		expect(controls.map(({ x, y }) => ({ x, y }))).toEqual([
			{ x: 22, y: 20 },
			{ x: 12, y: 80 },
		])
		expect(boundsOfControls(controls)).toEqual({
			minX: 12,
			minY: 20,
			maxX: 22,
			maxY: 80,
		})
		expect(nearestAxisAlignment(controls)).toMatchObject({
			axis: "vertical",
			coordinate: 17,
			handles: [{ x: 17, y: 20 }],
			points: [{ x: 17, y: 80 }],
		})
		expect(nearestAxisAlignment([...controls].reverse())).toMatchObject({
			axis: "vertical",
			coordinate: 17,
		})
		expect(translateSelectionControls(controls, 3, -4)).toMatchObject({
			handles: [{ x: 25, y: 16 }],
			points: [{ x: 15, y: 76 }],
		})
		expect(
			scaleSelectionControls(controls, {
				anchorX: 12,
				anchorY: 20,
				scaleX: 2,
				scaleY: 0.5,
			}),
		).toMatchObject({
			handles: [{ x: 32, y: 20 }],
			points: [{ x: 12, y: 50 }],
		})
		const rotated = rotateSelectionControls(controls, {
			pivotX: 12,
			pivotY: 20,
			angleRadians: Math.PI / 2,
		})
		expect(rotated.handles[0]).toMatchObject({ x: 12, y: 30 })
		expect(rotated.points[0]?.x).toBeCloseTo(-48)
		expect(rotated.points[0]?.y).toBeCloseTo(20)
	})

	it("includes a soft handle pair's owner in a rigid translation", () => {
		const node = {
			pointId: "point:soft-pair" as const,
			mode: "soft" as const,
			x: 0,
			y: 0,
			incoming: { x: -10, y: 0 },
			outgoing: { x: 20, y: 0 },
		}
		const selection = selectionForRigidTranslation(
			[node],
			[
				{ kind: "handle", pointId: node.pointId, handle: "incoming" },
				{ kind: "handle", pointId: node.pointId, handle: "outgoing" },
			],
		)
		expect(selection).toEqual([
			{ kind: "handle", pointId: node.pointId, handle: "incoming" },
			{ kind: "handle", pointId: node.pointId, handle: "outgoing" },
			{ kind: "node", pointId: node.pointId },
		])
		expect(
			translateSelectionControls(
				resolveSelectionControls([node], selection),
				0,
				10,
			),
		).toEqual({
			points: [{ pointId: node.pointId, x: 0, y: 10 }],
			handles: [
				{
					pointId: node.pointId,
					handle: "incoming",
					x: -10,
					y: 10,
				},
				{
					pointId: node.pointId,
					handle: "outgoing",
					x: 20,
					y: 10,
				},
			],
		})
	})

	it("derives all nine selection origins including half-unit centers", () => {
		const bounds = { minX: -10, minY: -21, maxX: 91, maxY: 80 }
		expect(selectionOriginPosition(bounds, "bottom-left")).toEqual({
			x: -10,
			y: -21,
		})
		expect(selectionOriginPosition(bounds, "center")).toEqual({
			x: 40.5,
			y: 29.5,
		})
		expect(selectionOriginPosition(bounds, "top-right")).toEqual({
			x: 91,
			y: 80,
		})
		expect(
			selectionScaleForDimension(bounds, "top-right", "width", 202),
		).toEqual({
			anchorX: 91,
			anchorY: 80,
			scaleX: 2,
			scaleY: 1,
		})
		expect(
			selectionScaleForDimension(bounds, "top-right", "width", 202, true),
		).toEqual({
			anchorX: 91,
			anchorY: 80,
			scaleX: 2,
			scaleY: 2,
		})
		expect(
			selectionScaleForDimension(bounds, "bottom-left", "height", 50.5, true),
		).toEqual({
			anchorX: -10,
			anchorY: -21,
			scaleX: 0.5,
			scaleY: 0.5,
		})
	})

	it("rejects undefined scaling from degenerate selection bounds", () => {
		const vertical = { minX: 12, minY: -5, maxX: 12, maxY: 25 }
		expect(
			selectionScaleForDimension(vertical, "center", "width", 20),
		).toBeNull()
		expect(
			selectionScaleForDimension(vertical, "center", "height", 60),
		).toEqual({
			anchorX: 12,
			anchorY: 10,
			scaleX: 1,
			scaleY: 2,
		})
		expect(
			selectionScaleForDimension(vertical, "center", "height", 60, true),
		).toBeNull()
		expect(
			selectionScaleForDimension(vertical, "center", "height", Infinity),
		).toBeNull()
	})

	it("uses a stable vertical tie break and returns complete contour targets", () => {
		const nodes = [
			{ pointId: "point:a" as const, mode: "hard" as const, x: 0, y: 0 },
			{
				pointId: "point:b" as const,
				mode: "hard" as const,
				x: 10,
				y: 10,
				incoming: { x: -2, y: 0 },
			},
		]
		const controls = resolveSelectionControls(nodes, [
			{ kind: "node", pointId: nodes[0]!.pointId },
			{ kind: "node", pointId: nodes[1]!.pointId },
		])
		expect(nearestAxisAlignment(controls)?.axis).toBe("vertical")
		expect(contourSelectionTargets(nodes)).toEqual([
			{ kind: "node", pointId: "point:a" },
			{ kind: "node", pointId: "point:b" },
			{ kind: "handle", pointId: "point:b", handle: "incoming" },
		])
	})

	it("finds nearest line and cubic segments in authored geometry", () => {
		const line = [
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
		]
		expect(nearestEditorSegment(line, false, { x: 25, y: 7 })).toMatchObject({
			segmentIndex: 0,
			amount: 0.25,
			x: 25,
			y: 0,
			distance: 7,
		})
		const curve = [
			{ x: 0, y: 0, outgoing: { x: 0, y: 100 } },
			{ x: 100, y: 0, incoming: { x: 0, y: 100 } },
		]
		const nearest = nearestEditorSegment(curve, false, { x: 50, y: 76 })
		expect(nearest?.segmentIndex).toBe(0)
		expect(nearest?.amount).toBeCloseTo(0.5, 3)
		expect(nearest?.x).toBeCloseTo(50, 3)
		expect(nearest?.y).toBeCloseTo(75, 3)
		expect(editorSegmentCubic(curve, 0, false)).not.toBeNull()
	})

	it("starts box selection over inactive glyph occurrences", () => {
		expect(canStartBoxSelectionOn("canvas-background")).toBe(true)
		expect(canStartBoxSelectionOn("typed-glyph")).toBe(true)
		expect(canStartBoxSelectionOn("outline-control-helper")).toBe(true)
		expect(canStartBoxSelectionOn("outline-segment-helper")).toBe(true)
		expect(canStartBoxSelectionOn("outline-point")).toBe(false)
		expect(canStartBoxSelectionOn("bezier-handle")).toBe(false)
		expect(canStartBoxSelectionOn("outline-segment")).toBe(false)
	})

	it("previews soft handles as one line and hard handles independently", () => {
		const node = {
			pointId: "point:test" as const,
			mode: "soft" as const,
			x: 0,
			y: 0,
			incoming: { x: -10, y: 0 },
			outgoing: { x: 20, y: 0 },
		}
		expect(previewHandleDrag(node, "incoming", { x: 0, y: 10 })).toEqual({
			...node,
			incoming: { x: 0, y: 10 },
			outgoing: { x: 0, y: -20 },
		})
		expect(
			previewHandleDrag({ ...node, mode: "hard" }, "incoming", {
				x: 0,
				y: 10,
			}),
		).toEqual({
			...node,
			mode: "hard",
			incoming: { x: 0, y: 10 },
		})
		expect(
			previewHandleDrag(
				{
					pointId: node.pointId,
					mode: node.mode,
					x: node.x,
					y: node.y,
					incoming: node.incoming,
				},
				"incoming",
				{ x: 0, y: 25 },
			),
		).toEqual({
			pointId: node.pointId,
			mode: node.mode,
			x: node.x,
			y: node.y,
			incoming: { x: -25, y: 0 },
		})
	})

	it("derives a one-sided soft handle angle from the handleless side", () => {
		const nodes = deriveOneSidedSoftHandles(
			[
				{
					pointId: "point:first" as const,
					mode: "soft" as const,
					x: 0,
					y: 0,
					incoming: { x: -20, y: 0 },
				},
				{
					pointId: "point:next" as const,
					mode: "hard" as const,
					x: 10,
					y: 10,
					incoming: { x: -10, y: 0 },
				},
			],
			false,
		)
		expect(nodes[0]?.incoming).toEqual({ x: 0, y: -20 })
	})

	it("toggles node modes in both directions", () => {
		expect(toggledNodeMode("soft")).toBe("hard")
		expect(toggledNodeMode("hard")).toBe("soft")
	})

	it("projects a mode toggle into the active layer and undo history", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		const pointId = workspace.document.glyphs
			.find((glyph) => glyph.id === oGlyphId)
			?.layers.find((layer) => layer.masterId === razorMasterId)?.contours[0]
			?.points[0]?.id
		if (pointId === undefined) throw new Error("Fixture node is missing.")

		workspace.font.actions.setNodeMode({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			pointId,
			mode: "hard",
		})
		expect(
			workspace.font.silo
				.getState(workspace.ui.activeLayer)
				?.contours.flatMap((contour) => contour.nodes)
				.find((point) => point.pointId === pointId)?.mode,
		).toBe("hard")

		workspace.font.undo(oGlyphId)
		expect(
			workspace.font.silo
				.getState(workspace.ui.activeLayer)
				?.contours.flatMap((contour) => contour.nodes)
				.find((point) => point.pointId === pointId)?.mode,
		).toBe("soft")
	})

	it("keeps a deleted handle absent when toggling its node back to soft", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		const contour = workspace.document.glyphs
			.find((glyph) => glyph.id === oGlyphId)
			?.layers.find((layer) => layer.masterId === razorMasterId)?.contours[0]
		const pointId = contour?.points[0]?.id
		const nextPointId = contour?.points[1]?.id
		if (pointId === undefined || nextPointId === undefined) {
			throw new Error("Fixture nodes are missing.")
		}

		workspace.font.actions.deleteSelection({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			pointIds: [],
			handles: [{ pointId, handle: "outgoing" }],
		})
		workspace.font.actions.setNodeMode({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			pointId,
			mode: "soft",
		})

		const nodes = workspace.font.silo
			.getState(workspace.ui.activeLayer)
			?.contours.flatMap((candidate) => candidate.nodes)
		const node = nodes?.find((candidate) => candidate.pointId === pointId)
		const next = nodes?.find((candidate) => candidate.pointId === nextPointId)
		if (node?.incoming === undefined || next === undefined) {
			throw new Error("Softened layer nodes did not project.")
		}
		expect(node.mode).toBe("soft")
		expect(node.outgoing).toBeUndefined()
		const tangent = {
			x: next.x + (next.incoming?.x ?? 0) - node.x,
			y: next.y + (next.incoming?.y ?? 0) - node.y,
		}
		expect(
			node.incoming.x * tangent.y - node.incoming.y * tangent.x,
		).toBeCloseTo(0)
		expect(
			node.incoming.x * tangent.x + node.incoming.y * tangent.y,
		).toBeLessThanOrEqual(0)
		const originalLength = Math.hypot(node.incoming.x, node.incoming.y)

		workspace.font.actions.movePoints({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			points: [{ pointId, x: node.x + 40, y: node.y - 60 }],
		})
		const movedNodes = workspace.font.silo
			.getState(workspace.ui.activeLayer)
			?.contours.flatMap((candidate) => candidate.nodes)
		const moved = movedNodes?.find((candidate) => candidate.pointId === pointId)
		const nextAfterMove = movedNodes?.find(
			(candidate) => candidate.pointId === nextPointId,
		)
		if (moved?.incoming === undefined || nextAfterMove === undefined) {
			throw new Error("Moved one-sided soft node did not project.")
		}
		const movedTangent = {
			x: nextAfterMove.x + (nextAfterMove.incoming?.x ?? 0) - moved.x,
			y: nextAfterMove.y + (nextAfterMove.incoming?.y ?? 0) - moved.y,
		}
		expect(
			moved.incoming.x * movedTangent.y - moved.incoming.y * movedTangent.x,
		).toBeCloseTo(0)
		expect(Math.hypot(moved.incoming.x, moved.incoming.y)).toBeCloseTo(
			originalLength,
		)
		expect(moved.incoming).not.toEqual(node.incoming)
	})

	it("slides beside an adjacent one-sided node using canonical layer geometry", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		workspace.font.silo.setState(workspace.ui.activeMasterId, razorMasterId)
		const contour = workspace.document.glyphs
			.find((glyph) => glyph.id === oGlyphId)
			?.layers.find((layer) => layer.masterId === razorMasterId)?.contours[0]
		const pointId = contour?.points[0]?.id
		const neighborId = contour?.points[1]?.id
		if (pointId === undefined || neighborId === undefined) {
			throw new Error("Fixture nodes are missing.")
		}
		for (const targetId of [pointId, neighborId]) {
			workspace.font.actions.deleteSelection({
				masterId: razorMasterId,
				glyphId: oGlyphId,
				pointIds: [],
				handles: [{ pointId: targetId, handle: "outgoing" }],
			})
			workspace.font.actions.setNodeMode({
				masterId: razorMasterId,
				glyphId: oGlyphId,
				pointId: targetId,
				mode: "soft",
			})
		}
		const beforeMove = workspace.font.silo
			.getState(workspace.ui.activeLayer)
			?.contours[0]?.nodes.find((node) => node.pointId === neighborId)
		if (beforeMove === undefined) throw new Error("Neighbor layer is missing.")
		workspace.font.actions.movePoints({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			points: [
				{
					pointId: neighborId,
					x: beforeMove.x + 37,
					y: beforeMove.y + 53,
				},
			],
		})
		const activeContour = workspace.font.silo.getState(workspace.ui.activeLayer)
			?.contours[0]
		const target = activeContour?.nodes.find((node) => node.pointId === pointId)
		const neighbor = activeContour?.nodes.find(
			(node) => node.pointId === neighborId,
		)
		const tangentNeighbor = activeContour?.tangentNodes?.find(
			(node) => node.pointId === neighborId,
		)
		if (
			activeContour === undefined ||
			target?.incoming === undefined ||
			neighbor?.incoming === undefined ||
			tangentNeighbor?.incoming === undefined
		) {
			throw new Error("Adjacent one-sided layer geometry is missing.")
		}
		const selection = selectedTangentSlideConstraint(
			[activeContour],
			[{ kind: "node", pointId }],
		)
		const constraint = selection?.constraint
		if (constraint === null || constraint === undefined) {
			throw new Error("Adjacent one-sided tangent constraint is missing.")
		}
		const reference = {
			x: tangentNeighbor.x + tangentNeighbor.incoming.x,
			y: tangentNeighbor.y + tangentNeighbor.incoming.y,
		}
		expect(constraint.end).toEqual(reference)
		expect(reference).not.toEqual({
			x: neighbor.x + neighbor.incoming.x,
			y: neighbor.y + neighbor.incoming.y,
		})
		const resolution = resolveTangentSlide(constraint, {
			x: (constraint.start.x + reference.x) / 2,
			y: (constraint.start.y + reference.y) / 2,
		})
		const next = resolution?.points[0]
		if (resolution === null || resolution === undefined || next === undefined) {
			throw new Error("Adjacent one-sided slide did not resolve.")
		}
		workspace.font.actions.slideSoftNode({
			masterId: razorMasterId,
			glyphId: oGlyphId,
			pointId,
			x: next.x,
			y: next.y,
			handles: resolution.handles.map(({ handle, x, y }) => ({
				handle,
				x,
				y,
			})),
		})
		const after = workspace.font.silo
			.getState(workspace.ui.activeLayer)
			?.contours[0]?.nodes.find((node) => node.pointId === pointId)
		expect(after).toMatchObject({ x: next.x, y: next.y })
		expect(after?.incoming).toBeDefined()
		if (after?.incoming === undefined) return
		expect(after.x + after.incoming.x).toBeCloseTo(constraint.start.x)
		expect(after.y + after.incoming.y).toBeCloseTo(constraint.start.y)
	})

	it("matches isolated and mixed one-sided transform previews to commits", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.enterGlyphEdit(0, oGlyphId)
		workspace.font.silo.setState(workspace.ui.activeMasterId, razorMasterId)
		const contour = workspace.document.glyphs
			.find((glyph) => glyph.id === oGlyphId)
			?.layers.find((layer) => layer.masterId === razorMasterId)?.contours[0]
		const pointId = contour?.points[0]?.id
		const neighborId = contour?.points[1]?.id
		if (pointId === undefined || neighborId === undefined) {
			throw new Error("Fixture nodes are missing.")
		}
		for (const targetId of [pointId, neighborId]) {
			workspace.font.actions.deleteSelection({
				masterId: razorMasterId,
				glyphId: oGlyphId,
				pointIds: [],
				handles: [{ pointId: targetId, handle: "outgoing" }],
			})
			workspace.font.actions.setNodeMode({
				masterId: razorMasterId,
				glyphId: oGlyphId,
				pointId: targetId,
				mode: "soft",
			})
		}
		const previewAndCommit = (
			deltas: readonly Readonly<{
				pointId: typeof pointId
				x: number
				y: number
			}>[],
		): void => {
			const activeContour = workspace.font.silo.getState(
				workspace.ui.activeLayer,
			)?.contours[0]
			if (activeContour?.tangentNodes === undefined) {
				throw new Error("Canonical tangent geometry is missing.")
			}
			const handles = deltas.map((delta) => {
				const node = activeContour.nodes.find(
					(candidate) => candidate.pointId === delta.pointId,
				)
				if (node?.incoming === undefined) {
					throw new Error("One-sided preview handle is missing.")
				}
				return {
					pointId: delta.pointId,
					handle: "incoming" as const,
					x: node.x + node.incoming.x + delta.x,
					y: node.y + node.incoming.y + delta.y,
				}
			})
			const result = { points: [], handles }
			const projected = projectSelectionTransformPreview(
				activeContour.tangentNodes,
				activeContour.closed,
				result,
			)
			workspace.font.actions.transformControls({
				masterId: razorMasterId,
				glyphId: oGlyphId,
				...result,
			})
			const committed = workspace.font.silo.getState(workspace.ui.activeLayer)
				?.contours[0]?.nodes
			for (const delta of deltas) {
				const previewNode = projected.find(
					(node) => node.pointId === delta.pointId,
				)
				const committedNode = committed?.find(
					(node) => node.pointId === delta.pointId,
				)
				if (
					previewNode?.incoming === undefined ||
					committedNode?.incoming === undefined
				) {
					throw new Error("Preview or committed handle is missing.")
				}
				expect(committedNode.x).toBeCloseTo(previewNode.x)
				expect(committedNode.y).toBeCloseTo(previewNode.y)
				expect(committedNode.incoming.x).toBeCloseTo(previewNode.incoming.x)
				expect(committedNode.incoming.y).toBeCloseTo(previewNode.incoming.y)
			}
		}

		previewAndCommit([{ pointId, x: 37, y: 53 }])
		previewAndCommit([
			{ pointId, x: -29, y: 17 },
			{ pointId: neighborId, x: 41, y: -23 },
		])
	})

	it("derives sidebearing from the resolved xMin and left phantom origin", () => {
		const resolved = resolveVariableGlyph(
			oGlyphId,
			{
				name: "O",
				advanceWidth: 500,
				leftSideBearing: 50,
				contours: [[{ x: 100, y: 0, onCurve: true }]],
				variations: [
					{
						region: { peak: { wght: 1 } },
						deltas: {
							points: [{ x: 30, y: 0 }],
							phantom: { left: 10, right: 25 },
						},
					},
				],
			},
			[
				{
					id: weightAxisId,
					tag: "wght",
					name: "Weight",
					min: 100,
					default: 100,
					max: 900,
				},
			],
			{ [weightAxisId]: 900 },
		)

		expect(resolved?.leftSideBearing).toBe(70)
		expect(resolved?.advanceWidth).toBe(515)
	})
})
