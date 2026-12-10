import { describe, expect, it } from "vite-plus/test"

import { evaluateMetricsKey, parseMetricsKey } from "../src/metrics-keys.ts"
import { createFontEditorState } from "../src/state.ts"
import type {
	EditorFontSource,
	EditorGlyphLayerSource,
	EditorGlyphSource,
	EditorMetricsKeys,
	GlyphId,
	MasterId,
} from "../src/types.ts"
import {
	blackMasterId,
	makeGeometricOEditorFont,
	razorMasterId,
} from "./fixtures/geometric-o.ts"

const masters = [razorMasterId, blackMasterId] as MasterId[]

/** A rectangle from `left` to `right` in an advance of `width`. */
function box(
	masterId: MasterId,
	name: string,
	[left, right, width]: readonly [number, number, number],
	metricsKeys?: EditorMetricsKeys,
): EditorGlyphLayerSource {
	const point = (index: number, x: number, y: number) => ({
		id: `point:${name}:${masterId}:${index}`,
		x,
		y,
		mode: "hard" as const,
	})
	return {
		masterId,
		advanceWidth: width,
		leftSideBearing: left,
		contours: [
			{
				id: `contour:${name}:${masterId}`,
				closed: true,
				points: [
					point(0, left, 0),
					point(1, left, 700),
					point(2, right, 700),
					point(3, right, 0),
				],
			},
		],
		anchors: [
			{ id: `anchor:${name}:${masterId}`, name: "top", x: 200, y: 700 },
		],
		...(metricsKeys === undefined ? {} : { metricsKeys }),
	} as EditorGlyphLayerSource
}

function glyph(
	name: string,
	boxes: Readonly<Record<MasterId, readonly [number, number, number]>>,
	metricsKeys?: EditorMetricsKeys,
	layerKeys: Readonly<Record<MasterId, EditorMetricsKeys>> = {},
): EditorGlyphSource {
	return {
		id: `glyph:${name}` as GlyphId,
		name,
		export: true,
		...(metricsKeys === undefined ? {} : { metricsKeys }),
		layers: masters.map((masterId) =>
			box(masterId, name, boxes[masterId]!, layerKeys[masterId]),
		),
	} as EditorGlyphSource
}

function font(...glyphs: EditorGlyphSource[]): EditorFontSource {
	const base = makeGeometricOEditorFont()
	return { ...base, glyphs: [...base.glyphs, ...glyphs] }
}

const both = (
	value: readonly [number, number, number],
): Record<MasterId, readonly [number, number, number]> => ({
	[razorMasterId]: value,
	[blackMasterId]: value,
})

function layer(
	editor: ReturnType<typeof createFontEditorState>,
	name: string,
	masterId: MasterId,
) {
	const source = editor.read.editorSource()!
	const found = source.glyphs
		.find((item) => item.name === name)!
		.layers.find((item) => item.masterId === masterId)!
	const xs = found.contours.flatMap((contour) =>
		contour.points.map((point) => point.x),
	)
	return {
		left: Math.min(...xs),
		right: found.advanceWidth - Math.max(...xs),
		width: found.advanceWidth,
		anchor: found.anchors?.[0]?.x,
	}
}

describe("metrics keys", () => {
	it("parses the Glyphs key forms", () => {
		expect(parseMetricsKey("H")).toEqual({
			term: { kind: "glyph", name: "H", opposite: false },
		})
		expect(parseMetricsKey("=|n")).toEqual({
			term: { kind: "glyph", name: "n", opposite: true },
		})
		expect(parseMetricsKey("=|")).toEqual({
			term: { kind: "glyph", opposite: true },
		})
		expect(parseMetricsKey("=one.numr-10")).toEqual({
			term: { kind: "glyph", name: "one.numr", opposite: false },
			operation: { operator: "-", operand: 10 },
		})
		expect(parseMetricsKey("=a-cy")).toEqual({
			term: { kind: "glyph", name: "a-cy", opposite: false },
		})
		expect(parseMetricsKey("=40")).toEqual({
			term: { kind: "number", value: 40 },
		})
		expect(parseMetricsKey("=H@200")).toBeNull()
		expect(parseMetricsKey("=H+n")).toBeNull()
	})

	it("evaluates sides, opposite sides, widths, and arithmetic", () => {
		const H = { leftSideBearing: 60, rightSideBearing: 40, advanceWidth: 700 }
		const self = { leftSideBearing: 0, rightSideBearing: 25, advanceWidth: 500 }
		const measure = (name: string) => (name === "H" ? H : undefined)
		expect(evaluateMetricsKey("H", "left", self, measure)).toBe(60)
		expect(evaluateMetricsKey("=|H", "left", self, measure)).toBe(40)
		expect(evaluateMetricsKey("=H", "width", self, measure)).toBe(700)
		expect(evaluateMetricsKey("=H*0.5", "right", self, measure)).toBe(20)
		expect(evaluateMetricsKey("=|", "left", self, measure)).toBe(25)
		expect(evaluateMetricsKey("=O", "left", self, measure)).toBeNull()
	})

	it("updates keyed glyphs after the glyphs they read, at every master", () => {
		const editor = createFontEditorState({ key: "metrics-keys/update" })
		editor.actions.load(
			font(
				// n reads H, and m reads n, so H → n → m.
				glyph("m", both([10, 410, 420]), { left: "n", right: "=|n" }),
				glyph("H", {
					[razorMasterId]: [50, 550, 640],
					[blackMasterId]: [70, 570, 700],
				}),
				glyph("n", both([0, 400, 400]), { left: "H", right: "=H+5" }),
			),
		)
		const result = editor.actions.updateMetrics()
		expect(result.issues).toEqual([])
		expect(result.changed.toSorted()).toEqual(["glyph:m", "glyph:n"])
		expect(layer(editor, "n", razorMasterId)).toEqual({
			left: 50,
			right: 95,
			width: 545,
			anchor: 250,
		})
		expect(layer(editor, "n", blackMasterId)).toMatchObject({
			left: 70,
			right: 135,
		})
		expect(layer(editor, "m", razorMasterId)).toMatchObject({
			left: 50,
			right: 50,
		})
		// Updating again changes nothing.
		expect(editor.actions.updateMetrics().changed).toEqual([])
	})

	it("uses a layer's own keys over the glyph's and lets width win over right", () => {
		const editor = createFontEditorState({ key: "metrics-keys/layers" })
		editor.actions.load(
			font(
				glyph("H", both([50, 550, 600])),
				glyph(
					"M",
					both([0, 400, 400]),
					{ left: "H", right: "H" },
					{ [blackMasterId]: { left: "=30", width: "=640" } },
				),
			),
		)
		editor.actions.updateMetrics({ glyphIds: ["glyph:M" as GlyphId] })
		expect(layer(editor, "M", razorMasterId)).toMatchObject({
			left: 50,
			right: 50,
		})
		expect(layer(editor, "M", blackMasterId)).toMatchObject({
			left: 30,
			width: 640,
		})
		const source = editor.read.editorSource()!
		expect(
			source.glyphs.find((item) => item.name === "M")!.layers[1]!.metricsKeys,
		).toEqual({ left: "=30", width: "=640" })
	})

	it("reports keys it cannot apply and leaves those sides alone", () => {
		const editor = createFontEditorState({ key: "metrics-keys/issues" })
		editor.actions.load(
			font(
				glyph("a", both([0, 400, 400]), { left: "=H@200", right: "missing" }),
				glyph("b", both([0, 400, 400]), { left: "c" }),
				glyph("c", both([0, 400, 400]), { left: "b" }),
			),
		)
		const result = editor.actions.updateMetrics({ masterIds: [razorMasterId] })
		expect(result.changed).toEqual([])
		expect(
			result.issues.map((issue) => [issue.glyphId, issue.side, issue.reason]),
		).toEqual([
			["glyph:a", "left", "unsupported"],
			["glyph:a", "right", "unmeasured"],
			["glyph:b", "left", "cycle"],
		])
	})

	it("sets and clears keys for the glyph and for one master, with undo", () => {
		const editor = createFontEditorState({ key: "metrics-keys/set" })
		editor.actions.load(font(glyph("H", both([50, 550, 600]))))
		const H = "glyph:H" as GlyphId
		editor.actions.setMetricsKeys({
			glyphId: H,
			keys: { left: "=O", right: " =|O " },
		})
		editor.actions.setMetricsKeys({
			glyphId: H,
			masterId: blackMasterId,
			keys: { width: "=600" },
		})
		editor.actions.setMetricsKeys({ glyphId: H, keys: { left: null } })
		const read = () =>
			editor.read.editorSource()!.glyphs.find((item) => item.id === H)!
		expect(read().metricsKeys).toEqual({ right: "=|O" })
		expect(read().layers[1]!.metricsKeys).toEqual({ width: "=600" })
		editor.undo(H)
		expect(read().metricsKeys).toEqual({ left: "=O", right: "=|O" })
		expect(() =>
			editor.actions.setMetricsKeys({
				glyphId: H,
				masterId: "master:none" as MasterId,
				keys: {},
			}),
		).toThrow("no master:none layer")
	})
})
