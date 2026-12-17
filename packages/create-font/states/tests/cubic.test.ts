import { expect, it } from "vite-plus/test"
import {
	CREATE_CUBIC_FONT_FORMAT,
	instantiateGlyph,
	type GlyphId,
} from "@create-font/target"
import { createFontEditorState } from "../src/index.ts"
import { makeGeometricOEditorFont } from "./fixtures/geometric-o.ts"

it("projects master stem widths without treating empty slots as stems", () => {
	const source = makeGeometricOEditorFont()
	const editor = createFontEditorState({
		key: "cubic/stems",
		outlines: "cubic",
	})
	editor.actions.load({
		...source,
		masters: source.masters.map((m) => ({
			...m,
			stemWidths: {
				horizontal: [40, 0],
				vertical: [m.kind === "default" ? 60 : 110],
			},
		})),
	})
	const result = editor.read.compilation()
	if (!result.ok) throw new Error(JSON.stringify(result))
	expect(result.font.stemWidths).toEqual([
		{ horizontal: true, width: 40, variations: [] },
		{
			horizontal: false,
			width: 60,
			variations: [expect.objectContaining({ width: 50 })],
		},
	])
})

it("projects design zones independently from line spacing and solves master overrides", () => {
	const source = makeGeometricOEditorFont()
	const editor = createFontEditorState({
		key: "cubic/zones",
		outlines: "cubic",
	})
	const metrics = {
		...source.metrics,
		typoAscender: 999,
		ascender: 800,
		xHeight: 500,
		overshoots: {
			...source.metrics.overshoots,
			baseline: 30,
			xHeight: 30,
			ascender: 30,
			descender: 20,
		},
	}
	editor.actions.load({
		...source,
		metrics,
		masters: source.masters.map((m) =>
			m.kind === "source"
				? {
						...m,
						alignmentZones: [{ name: "xHeight", position: 540, overshoot: 20 }],
					}
				: m,
		),
	})
	const result = editor.read.compilation()
	if (!result.ok) throw new Error(JSON.stringify(result))
	expect(result.font.metrics.ascender).toBe(999)
	expect(result.font.alignmentZones).toEqual(
		expect.arrayContaining([
			{ position: 0, overshoot: -30, variations: [] },
			{ position: metrics.descender, overshoot: -20, variations: [] },
			{ position: 800, overshoot: 30, variations: [] },
			{
				position: 500,
				overshoot: 30,
				variations: [expect.objectContaining({ position: 40, overshoot: -10 })],
			},
		]),
	)
})

it("preserves authored fractional cubic handles and elevates the matching straight segment", () => {
	const source = makeGeometricOEditorFont()
	const glyph = source.glyphs[1]!
	const master = glyph.layers[0]!
	const outer = master.contours[0]!
	const [a, b, ...rest] = outer.points
	const editor = createFontEditorState({
		key: "cubic/compatible",
		outlines: "cubic",
	})
	const straight = {
		...outer,
		points: [
			{
				id: a!.id,
				mode: "hard" as const,
				x: a!.x,
				y: a!.y,
				incoming: a!.incoming!,
			},
			{
				id: b!.id,
				mode: "hard" as const,
				x: b!.x,
				y: b!.y,
				outgoing: b!.outgoing!,
			},
			...rest,
		],
	}
	const layer = { ...master, contours: [straight, ...master.contours.slice(1)] }
	const mixed = { ...glyph, layers: [layer, ...glyph.layers.slice(1)] }
	editor.actions.load({ ...source, glyphs: [source.glyphs[0]!, mixed] })
	const result = editor.read.compilation()
	if (!result.ok)
		throw new Error(
			JSON.stringify(
				result.stage === "projection-failed"
					? result.projectionErrors
					: result.ingestionErrors,
			),
		)
	expect(result.font.format).toBe(CREATE_CUBIC_FONT_FORMAT)
	for (const [wght, amount] of [
		[100, 0],
		[500, 0.5],
		[900, 1],
	] as const) {
		const contour = instantiateGlyph(result.font, 1 as GlyphId, { wght })
			.contours[0]!
		expect(contour).toHaveLength(12)
		expect(contour.map((p) => p.onCurve)).toEqual(
			Array.from({ length: 12 }, (_, i) => i % 3 === 0),
		)
		expect(contour[1]!.x).toBeCloseTo(500 + (400 * (1 + amount)) / 3, 4)
		expect(contour[1]!.y).toBeCloseTo(800 - (400 * (1 - amount)) / 3, 4)
		expect(contour[2]!.x).toBeCloseTo(900 - (400 * (1 - amount)) / 3, 4)
		expect(contour[2]!.y).toBeCloseTo(400 + (400 * (1 + amount)) / 3, 4)
	}
})
