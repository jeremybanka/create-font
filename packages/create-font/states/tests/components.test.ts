import { describe, expect, it } from "vite-plus/test"

import { createFontEditorState } from "../src/state.ts"
import type {
	EditorComponentSource,
	EditorContourSource,
	EditorFontSource,
	EditorGlyphCategory,
	EditorGlyphSource,
	GlyphId,
	MasterId,
} from "../src/types.ts"
import {
	blackMasterId,
	makeGeometricOEditorFont,
	razorMasterId,
} from "./fixtures/geometric-o.ts"

const masters = [razorMasterId, blackMasterId] as const

function polygon(
	id: string,
	points: readonly (readonly [number, number])[],
): EditorContourSource {
	return {
		id: `contour:${id}`,
		closed: true,
		points: points.map(([x, y], index) => ({
			id: `point:${id}:${index}`,
			mode: "hard",
			x,
			y,
		})),
	}
}

interface GlyphSpec {
	readonly name: string
	readonly category?: EditorGlyphCategory
	readonly advanceWidth?: number
	readonly contours?: (
		masterId: MasterId,
	) => readonly (readonly [number, number])[][]
	readonly components?: (
		masterId: MasterId,
	) => readonly Omit<EditorComponentSource, "id">[]
}

function glyph(spec: GlyphSpec): EditorGlyphSource {
	return {
		id: `glyph:${spec.name}`,
		name: spec.name,
		export: true,
		...(spec.category === undefined ? {} : { category: spec.category }),
		layers: masters.map((masterId) => ({
			masterId,
			advanceWidth: spec.advanceWidth ?? 600,
			leftSideBearing: 0,
			contours: (spec.contours?.(masterId) ?? []).map((points, index) =>
				polygon(`${spec.name}:${masterId}:${index}`, points),
			),
			components: (spec.components?.(masterId) ?? []).map(
				(component, index) => ({
					...component,
					id: `component:${spec.name}:${masterId}:${index}`,
				}),
			),
		})),
	}
}

function font(...glyphs: EditorGlyphSource[]): EditorFontSource {
	const base = makeGeometricOEditorFont()
	return { ...base, glyphs: [...base.glyphs, ...glyphs] }
}

function load(source: EditorFontSource, key: string) {
	const editor = createFontEditorState({ key: `components/${key}` })
	editor.actions.load(source)
	return editor
}

const bar = glyph({
	name: "bar",
	contours: (masterId) => [
		masterId === razorMasterId
			? [
					[0, 0],
					[100, 0],
					[100, 300],
					[0, 300],
				]
			: [
					[0, 0],
					[200, 0],
					[200, 300],
					[0, 300],
				],
	],
})

describe("components", () => {
	it("compiles components as transformed copies of their base outlines", () => {
		const composite = glyph({
			name: "composite",
			components: () => [
				{ glyphId: "glyph:bar", x: 10, y: 20 },
				{ glyphId: "glyph:bar", x: 600, y: 0, scaleX: -1 },
			],
		})
		const editor = load(font(bar, composite), "transform")
		const layer = editor.read.glyphLayer(
			razorMasterId,
			"glyph:composite" as GlyphId,
		)
		expect(layer.ok).toBe(true)
		if (!layer.ok) return
		expect(layer.value.contours).toEqual([
			[
				{ x: 10, y: 20, onCurve: true },
				{ x: 110, y: 20, onCurve: true },
				{ x: 110, y: 320, onCurve: true },
				{ x: 10, y: 320, onCurve: true },
			],
			// Mirrored copies keep their fill by reversing direction while
			// starting at the same point.
			[
				{ x: 600, y: 0, onCurve: true },
				{ x: 600, y: 300, onCurve: true },
				{ x: 500, y: 300, onCurve: true },
				{ x: 500, y: 0, onCurve: true },
			],
		])
		expect(editor.read.compilation().ok).toBe(true)
		const source = editor.read.editorSource()
		expect(
			source?.glyphs.find((item) => item.name === "composite")?.layers[0],
		).toMatchObject({
			leftSideBearing: 10,
			contours: [],
			components: [
				{ glyphId: "glyph:bar", x: 10, y: 20 },
				{ glyphId: "glyph:bar", x: 600, y: 0, scaleX: -1 },
			],
		})
	})

	it("interpolates components with their base glyphs", () => {
		const composite = glyph({
			name: "composite",
			components: (masterId) => [
				{ glyphId: "glyph:bar", x: masterId === razorMasterId ? 0 : 50, y: 0 },
			],
		})
		const compilation = load(
			font(bar, composite),
			"variation",
		).read.compilation()
		expect(compilation.ok).toBe(true)
	})

	it("rejects component cycles and masters that disagree on components", () => {
		const loop = glyph({
			name: "loop",
			components: () => [{ glyphId: "glyph:loop", x: 0, y: 0 }],
		})
		const cyclic = load(font(loop), "cycle").read.compilation()
		expect(!cyclic.ok && cyclic.stage).toBe("projection-failed")
		if (!cyclic.ok && cyclic.stage === "projection-failed")
			expect(cyclic.projectionErrors).toContainEqual(
				expect.objectContaining({ code: "component.cycle" }),
			)

		const mismatched = glyph({
			name: "mismatched",
			components: (masterId) =>
				masterId === razorMasterId
					? [{ glyphId: "glyph:bar", x: 0, y: 0 }]
					: [],
		})
		const compilation = load(
			font(bar, mismatched),
			"mismatch",
		).read.compilation()
		expect(!compilation.ok && compilation.stage).toBe("projection-failed")
		if (compilation.ok || compilation.stage !== "projection-failed") return
		expect(compilation.projectionErrors).toContainEqual(
			expect.objectContaining({ code: "compatibility.component_count" }),
		)
	})

	it("keeps anchors in source and gives nonspacing marks no advance", () => {
		const mark: EditorGlyphSource = {
			...glyph({
				name: "acutecomb",
				category: "nonspacing-mark",
				advanceWidth: 500,
				contours: () => [
					[
						[200, 700],
						[300, 700],
						[300, 800],
					],
				],
			}),
		}
		const withAnchor: EditorGlyphSource = {
			...mark,
			layers: mark.layers.map((layer) => ({
				...layer,
				anchors: [
					{
						id: `anchor:acutecomb:${layer.masterId}:_top`,
						name: "_top",
						x: 250,
						y: 700,
					},
				],
			})),
		}
		const editor = load(font(withAnchor), "mark")
		for (const masterId of masters) {
			const layer = editor.read.glyphLayer(
				masterId,
				"glyph:acutecomb" as GlyphId,
			)
			expect(layer.ok && layer.value.advanceWidth).toBe(0)
		}
		const source = editor.read.editorSource()
		const read = source?.glyphs.find((item) => item.name === "acutecomb")
		expect(read?.category).toBe("nonspacing-mark")
		expect(read?.layers[0]?.advanceWidth).toBe(500)
		expect(read?.layers[0]?.anchors).toEqual([
			{
				id: `anchor:acutecomb:${razorMasterId}:_top`,
				name: "_top",
				x: 250,
				y: 700,
			},
		])
		expect(editor.read.compilation().ok).toBe(true)
	})
})

describe("open corners across masters", () => {
	// A square whose bottom-right corner overshoots in both directions: the
	// path runs past the corner and back, the way Glyphs draws open corners.
	const openCorner = [
		[0, 0],
		[620, 0],
		[600, -20],
		[600, 400],
		[0, 400],
	] as const
	// The same points, but the overshoot no longer crosses the other edge.
	const closedCorner = [
		[0, 0],
		[580, 0],
		[600, -20],
		[600, 400],
		[0, 400],
	] as const

	it("collapses a corner only when every master recognizes it", () => {
		const both = glyph({ name: "both", contours: () => [[...openCorner]] })
		const one = glyph({
			name: "one",
			contours: (masterId) => [
				masterId === razorMasterId ? [...openCorner] : [...closedCorner],
			],
		})
		const editor = load(font(both, one), "corner-consensus")
		const counts = (name: string) =>
			masters.map((masterId) => {
				const layer = editor.read.glyphLayer(masterId, `glyph:${name}`)
				return layer.ok ? layer.value.contours[0]?.length : undefined
			})
		expect(counts("both")).toEqual([4, 4])
		expect(counts("one")).toEqual([5, 5])
		expect(editor.read.compilation().ok).toBe(true)
	})
})
