import { describe, expect, it } from "vite-plus/test"

import { propagateAnchors } from "../src/mark-layout.ts"
import { createFontEditorState } from "../src/state.ts"
import type {
	EditorComponentSource,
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

type Anchors = Readonly<Record<string, readonly [number, number]>>

interface GlyphSpec {
	readonly name: string
	readonly category?: EditorGlyphCategory
	/** Anchors per master; the Black master defaults to the Razor ones. */
	readonly anchors?: Anchors
	readonly blackAnchors?: Anchors
	readonly components?: readonly Omit<EditorComponentSource, "id">[]
}

function glyph(spec: GlyphSpec): EditorGlyphSource {
	return {
		id: `glyph:${spec.name}` as GlyphId,
		name: spec.name,
		export: true,
		...(spec.category === undefined ? {} : { category: spec.category }),
		layers: masters.map((masterId) => {
			const anchors =
				masterId === blackMasterId
					? (spec.blackAnchors ?? spec.anchors)
					: spec.anchors
			return {
				masterId,
				advanceWidth: 600,
				leftSideBearing: 0,
				contours: [],
				components: (spec.components ?? []).map((component, index) => ({
					...component,
					id: `component:${spec.name}:${masterId}:${index}`,
				})),
				anchors: Object.entries(anchors ?? {}).map(([name, [x, y]]) => ({
					id: `anchor:${spec.name}:${masterId}:${name}`,
					name,
					x,
					y,
				})),
			}
		}) as EditorGlyphSource["layers"],
	} as EditorGlyphSource
}

const A = glyph({
	name: "A",
	anchors: { top: [300, 700], bottom: [300, 0] },
	blackAnchors: { top: [350, 750], bottom: [300, 0] },
})
const acutecomb = glyph({
	name: "acutecomb",
	category: "nonspacing-mark",
	anchors: { _top: [100, 600], top: [100, 800] },
})
const gravecomb = glyph({
	name: "gravecomb",
	category: "nonspacing-mark",
	anchors: { _top: [100, 600], top: [100, 800] },
})
const Aacute = glyph({
	name: "Aacute",
	components: [
		{ glyphId: "glyph:A" as GlyphId, x: 0, y: 0 },
		{ glyphId: "glyph:acutecomb" as GlyphId, x: 200, y: 100 },
	],
})
// A spacing accent built from a combining mark.
const acute = glyph({
	name: "acute",
	components: [{ glyphId: "glyph:acutecomb" as GlyphId, x: 0, y: 0 }],
})
const f_i = glyph({
	name: "f_i",
	anchors: { caret: [240, 0] },
	blackAnchors: { caret: [270, 0] },
})

function font(): EditorFontSource {
	const base = makeGeometricOEditorFont()
	return {
		...base,
		glyphs: [...base.glyphs, A, acutecomb, gravecomb, Aacute, acute, f_i],
		cmap: [
			...base.cmap,
			{ codePoint: 0x41, glyphId: A.id },
			{ codePoint: 0x301, glyphId: acutecomb.id },
			{ codePoint: 0x300, glyphId: gravecomb.id },
			{ codePoint: 0xc1, glyphId: Aacute.id },
			{ codePoint: 0xb4, glyphId: acute.id },
		],
	}
}

describe("generated mark layout", () => {
	it("propagates anchors for the requested glyphs only", () => {
		const anchors = propagateAnchors(font(), razorMasterId as MasterId, [
			Aacute.id,
		])
		expect([...anchors.keys()].sort()).toEqual(
			[A.id, Aacute.id, acutecomb.id].sort(),
		)
	})

	it("propagates anchors through components as Glyphs does", () => {
		const anchors = propagateAnchors(font(), razorMasterId as MasterId)
		// The base's anchors, then the accent's top, moved by its offset; the
		// accent's attaching `_top` stays with the accent.
		expect(Object.fromEntries(anchors.get(Aacute.id)!)).toEqual({
			bottom: { x: 300, y: 0 },
			top: { x: 300, y: 900 },
		})
		expect(Object.fromEntries(anchors.get(acute.id)!)).toEqual({
			_top: { x: 100, y: 600 },
			top: { x: 100, y: 800 },
		})
	})

	it("builds variable kerning through groups, and default kerning for previews", () => {
		const base = font()
		const editor = createFontEditorState({ key: "mark-layout/kerning" })
		editor.actions.load({
			...base,
			glyphs: base.glyphs.map((item) =>
				item.id === A.id || item.id === Aacute.id
					? { ...item, kerningGroups: { right: "A" } }
					: item,
			),
			kerning: [
				{
					left: "@A",
					right: A.id,
					values: { [razorMasterId]: -40, [blackMasterId]: -100 },
				},
				// Black has no exception, so the group pair applies there.
				{ left: Aacute.id, right: A.id, values: { [razorMasterId]: -10 } },
			],
		})
		const compilation = editor.read.compilation()
		if (!compilation.ok) throw new Error("compilation failed")
		const names = compilation.font.glyphs.map((item) => String(item.name))
		const index = (name: string) => names.indexOf(name)
		expect(
			compilation.font.kerning.map((pair) => [
				names[Number(pair.left)],
				names[Number(pair.right)],
				Number(pair.value),
			]),
		).toEqual([
			["A", "A", -40],
			["Aacute", "A", -10],
		])
		expect(editor.read.generatedLayout()?.kerning).toEqual([
			{
				left: index("A"),
				right: index("A"),
				xAdvance: -40,
				xAdvanceDeltas: [-60],
			},
			{
				left: index("Aacute"),
				right: index("A"),
				xAdvance: -10,
				xAdvanceDeltas: [-90],
			},
		])
	})

	it("builds mark, mkmk, and GDEF classes with variable anchors", () => {
		const editor = createFontEditorState({ key: "mark-layout/build" })
		editor.actions.load(font())
		const compilation = editor.read.compilation()
		if (!compilation.ok) throw new Error("compilation failed")
		const names = compilation.font.glyphs.map((item) => String(item.name))
		const index = (name: string) => names.indexOf(name)
		const layout = editor.read.generatedLayout()!

		expect(
			layout.glyphClasses?.map(({ glyph, glyphClass }) => [
				names[glyph],
				glyphClass,
			]),
		).toEqual([
			["A", 1],
			["acutecomb", 3],
			["gravecomb", 3],
			["Aacute", 1],
			["f_i", 2],
		])
		expect(layout.variationRegions).toHaveLength(1)
		expect(layout.ligatureCarets).toEqual([
			{ glyph: index("f_i"), positions: [{ x: 240, xDeltas: [30] }] },
		])

		const [mark, mkmk] = layout.gposFeatures!
		expect(mark?.tag).toBe("mark")
		expect(mark?.lookups).toEqual([
			{
				type: "markToBase",
				flags: 0,
				classCount: 1,
				marks: [
					{
						glyph: index("acutecomb"),
						markClass: 0,
						anchor: { x: 100, y: 600, xDeltas: [0], yDeltas: [0] },
					},
					{
						glyph: index("gravecomb"),
						markClass: 0,
						anchor: { x: 100, y: 600, xDeltas: [0], yDeltas: [0] },
					},
				],
				// The spacing accent is not a base.
				bases: [
					{
						glyph: index("A"),
						anchors: [{ x: 300, y: 700, xDeltas: [50], yDeltas: [50] }],
					},
					{
						glyph: index("Aacute"),
						anchors: [{ x: 300, y: 900, xDeltas: [0], yDeltas: [0] }],
					},
				],
			},
		])
		expect(mkmk?.tag).toBe("mkmk")
		expect(mkmk?.lookups).toMatchObject([
			{ type: "markToMark", flags: 0x10, markFilteringSet: 0 },
		])
		expect(
			layout.markFilteringSets?.map((set) => set.map((glyph) => names[glyph])),
		).toEqual([["acutecomb", "gravecomb"]])
	})
})
