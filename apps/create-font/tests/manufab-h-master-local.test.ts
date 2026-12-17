import { resolve } from "node:path"

import { describe, expect, it } from "vite-plus/test"
import { createFontEditorState } from "@create-font/states"

import { loadEditorFontSourceDirectory } from "../src/source-service.ts"

describe("Manufab H master-local editing", () => {
	it.each(["Bold", "Light"])(
		"moves four %s points exactly once and preserves the other master",
		async (name) => {
			const source = await loadEditorFontSourceDirectory(
				resolve(import.meta.dirname, "../../../fonts/manufab"),
			)
			expect(source.editorVersion).toBe(7)
			const h = source.glyphs.find((glyph) => glyph.id === "glyph:H")
			const master = source.masters.find((entry) => entry.name === name)
			if (master === undefined) throw new Error("Missing Manufab master.")
			const layer = h?.layers.find((entry) => entry.masterId === master.id)
			const other = h?.layers.find((entry) => entry.masterId !== master.id)
			const selected = layer?.contours[2]?.points
			if (other === undefined || selected?.length !== 4)
				throw new Error(
					"Expected Manufab H with a four-point crossbar in both masters.",
				)
			const editor = createFontEditorState({ key: `regression/h/${name}` })
			editor.actions.load(source)
			editor.actions.transformControls({
				masterId: master.id,
				glyphId: "glyph:H",
				points: selected.map((point) => ({
					pointId: point.id,
					x: point.x + 25,
					y: point.y - 10,
				})),
				handles: [],
			})

			const after = editor.read.editorGlyphSource("glyph:H")
			const moved = after?.layers.find((entry) => entry.masterId === master.id)
				?.contours[2]?.points
			expect(moved).toHaveLength(4)
			expect(new Set(moved?.map((point) => point.id)).size).toBe(4)
			expect(moved?.map(({ x, y }) => ({ x, y }))).toEqual(
				selected.map((point) => ({ x: point.x + 25, y: point.y - 10 })),
			)
			expect(
				after?.layers.find((entry) => entry.masterId === other.masterId),
			).toEqual(other)
		},
	)
})
