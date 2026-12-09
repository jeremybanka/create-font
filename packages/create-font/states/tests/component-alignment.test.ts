import { describe, expect, it } from "vite-plus/test"

import { alignComponents } from "../src/component-alignment.ts"
import { createFontEditorState } from "../src/state.ts"
import type {
	EditorComponentSource,
	EditorFontSource,
	EditorGlyphCategory,
	EditorGlyphLayerSource,
	EditorGlyphSource,
	GlyphId,
	MasterId,
} from "../src/types.ts"
import {
	blackMasterId,
	makeGeometricOEditorFont,
	razorMasterId,
} from "./fixtures/geometric-o.ts"

const masters = [razorMasterId, blackMasterId] as MasterId[]

interface Spec {
	readonly name: string
	readonly category?: EditorGlyphCategory
	/** A rectangle from `box[0]` to `box[1]`, 700 high. */
	readonly box?: readonly [number, number]
	readonly width?: number
	readonly anchors?: Readonly<Record<string, readonly [number, number]>>
	readonly components?: readonly Omit<EditorComponentSource, "id">[]
}

function glyph(spec: Spec): EditorGlyphSource {
	return {
		id: `glyph:${spec.name}` as GlyphId,
		name: spec.name,
		export: true,
		...(spec.category === undefined ? {} : { category: spec.category }),
		layers: masters.map((masterId): EditorGlyphLayerSource => ({
			masterId,
			advanceWidth: spec.width ?? 0,
			leftSideBearing: spec.box?.[0] ?? 0,
			contours:
				spec.box === undefined
					? []
					: [
							{
								id: `contour:${spec.name}:${masterId}`,
								closed: true,
								points: (
									[
										[spec.box[0], 0],
										[spec.box[0], 700],
										[spec.box[1], 700],
										[spec.box[1], 0],
									] as const
								).map(([x, y], index) => ({
									id: `point:${spec.name}:${masterId}:${index}`,
									x,
									y,
									mode: "hard" as const,
								})),
							},
						],
			...(spec.components === undefined
				? {}
				: {
						components: spec.components.map((component, index) => ({
							...component,
							id: `component:${spec.name}:${masterId}:${index}`,
						})),
					}),
			...(spec.anchors === undefined
				? {}
				: {
						anchors: Object.entries(spec.anchors).map(([name, [x, y]]) => ({
							id: `anchor:${spec.name}:${masterId}:${name}`,
							name,
							x,
							y,
						})),
					}),
		})),
	} as EditorGlyphSource
}

const ref = (
	name: string,
	x = 0,
	y = 0,
	extra: Partial<EditorComponentSource> = {},
): Omit<EditorComponentSource, "id"> => ({
	glyphId: `glyph:${name}` as GlyphId,
	x,
	y,
	...extra,
})

function font(): EditorFontSource {
	const base = makeGeometricOEditorFont()
	return {
		...base,
		glyphs: [
			...base.glyphs,
			glyph({
				name: "A",
				box: [50, 550],
				width: 600,
				anchors: { top: [300, 700], bottom: [300, 0] },
			}),
			glyph({ name: "f", box: [20, 280], width: 300 }),
			glyph({ name: "comma", box: [0, 100], width: 200 }),
			glyph({
				name: "acutecomb",
				category: "nonspacing-mark",
				anchors: { _top: [100, 600], top: [100, 800] },
			}),
			glyph({
				name: "gravecomb",
				category: "nonspacing-mark",
				anchors: { _top: [50, 600], top: [50, 820] },
			}),
			glyph({
				name: "Aacute",
				width: 600,
				components: [ref("A"), ref("acutecomb", 200, 100)],
			}),
			glyph({
				name: "Aacutegrave",
				width: 600,
				components: [
					ref("A"),
					ref("acutecomb", 200, 100),
					ref("gravecomb", 250, 300),
				],
			}),
			glyph({ name: "f_f", width: 600, components: [ref("f"), ref("f", 300)] }),
			glyph({
				name: "Acomma",
				width: 600,
				components: [ref("A"), ref("comma", 10, 20)],
			}),
			// A raised copy: Glyphs does not align it, so neither do edits.
			glyph({ name: "A.sups", width: 600, components: [ref("A", 0, 400)] }),
			glyph({
				name: "Afree",
				width: 600,
				components: [
					ref("A"),
					ref("acutecomb", 0, 0, { alignment: "disabled" }),
				],
			}),
		],
	}
}

const id = (name: string) => `glyph:${name}` as GlyphId

describe("automatic component alignment", () => {
	it("attaches marks to anchors, stacks them, and sets ligatures side by side", () => {
		const source = font()
		const positions = (name: string) =>
			alignComponents(source, razorMasterId, id(name))
		expect(positions("Aacute")).toEqual({
			components: [
				{ x: 0, y: 0 },
				{ x: 200, y: 100 },
			],
			advanceWidth: 600,
		})
		expect(positions("Aacutegrave")?.components[2]).toEqual({ x: 250, y: 300 })
		expect(positions("f_f")).toEqual({
			components: [
				{ x: 0, y: 0 },
				{ x: 300, y: 0 },
			],
			advanceWidth: 600,
		})
		// Nothing to attach to: the comma keeps its authored position.
		expect(positions("Acomma")?.components[1]).toEqual({ x: 10, y: 20 })
		expect(positions("Afree")?.components[1]).toEqual({ x: 0, y: 0 })
		expect(positions("A.sups")?.components[0]).toEqual({ x: 0, y: 0 })
		expect(positions("A")).toBeNull()
	})

	it("keeps aligned composites aligned when their base is respaced, with undo", () => {
		const editor = createFontEditorState({ key: "component-alignment/edit" })
		editor.actions.load(font())
		const layer = (name: string, masterId: MasterId = razorMasterId) =>
			editor.read
				.editorSource()!
				.glyphs.find((glyph) => glyph.name === name)!
				.layers.find((item) => item.masterId === masterId)!
		const xs = (name: string) =>
			layer(name).components!.map((component) => [component.x, component.y])

		editor.silo.setState(
			editor.selectors.leftSideBearing,
			[razorMasterId, id("A")],
			70,
		)
		// A's anchors moved with its outline, so the marks follow.
		expect(layer("A").anchors?.find((anchor) => anchor.name === "top")?.x).toBe(
			320,
		)
		expect(xs("Aacute")).toEqual([
			[0, 0],
			[220, 100],
		])
		expect(xs("Aacutegrave")[2]).toEqual([270, 300])
		expect(layer("Aacute").advanceWidth).toBe(620)
		// The other master, the raised copy, and the disabled mark are untouched.
		expect(layer("Aacute", blackMasterId).components![1]!.x).toBe(200)
		expect(xs("A.sups")).toEqual([[0, 400]])
		expect(layer("A.sups").advanceWidth).toBe(600)
		expect(xs("Afree")[1]).toEqual([0, 0])

		editor.undo(id("A"))
		expect(layer("A").advanceWidth).toBe(600)
		expect(xs("Aacute")[1]).toEqual([200, 100])
		expect(layer("Aacute").advanceWidth).toBe(600)
	})

	it("follows base widths but not widths or positions set by hand", () => {
		const editor = createFontEditorState({ key: "component-alignment/width" })
		editor.actions.load(font())
		const width = (name: string) =>
			editor.read.editorSource()!.glyphs.find((glyph) => glyph.name === name)!
				.layers[0]!.advanceWidth
		editor.actions.setHorizontalMetrics({
			masterId: razorMasterId,
			glyphId: id("f"),
			advanceWidth: 320,
		})
		expect(width("f_f")).toBe(640)
		// Setting the ligature's own width keeps it.
		editor.actions.setHorizontalMetrics({
			masterId: razorMasterId,
			glyphId: id("f_f"),
			advanceWidth: 700,
		})
		editor.actions.setHorizontalMetrics({
			masterId: razorMasterId,
			glyphId: id("f"),
			advanceWidth: 300,
		})
		expect(width("f_f")).toBe(700)
		const second = editor.read
			.editorSource()!
			.glyphs.find((glyph) => glyph.name === "f_f")!.layers[0]!.components![1]!
		expect(second.x).toBe(300)
	})
})
