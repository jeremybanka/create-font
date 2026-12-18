import { resolve } from "node:path"

import { expect, it } from "vite-plus/test"
import { createFontEditorState, type GlyphId } from "@create-font/states"

import { loadEditorFontSourceDirectory } from "../src/source-service.ts"

it("keeps Segnavia Italic marks attached when a base is respaced", async () => {
	const source = await loadEditorFontSourceDirectory(
		resolve(import.meta.dirname, "../../../fonts/segnavia-italic"),
	)
	const editor = createFontEditorState({ key: "regression/segnavia-anchors" })
	editor.actions.load(source)
	for (const master of source.masters) {
		// Component translations are stored in whole units. Rescaling a mark
		// can yield fractional coordinates while editing.
		const x = (id: GlyphId) => {
			const value = editor.read
				.editorGlyphSource(id)
				?.layers.find((layer) => layer.masterId === master.id)
				?.components?.[1]?.x
			if (value === undefined) throw new Error(`Missing accent on ${id}`)
			return Math.round(value) || 0
		}
		for (const [base, variants] of [
			["glyph:a", ["glyph:abreve", "glyph:adieresis", "glyph:atilde"]],
			["glyph:e", ["glyph:ecircumflex", "glyph:ecircumflexhookabove"]],
			["glyph:idotless", ["glyph:idieresis", "glyph:icircumflex"]],
			["glyph:W", ["glyph:Wdieresis", "glyph:Wacute"]],
		] as const) {
			const before = variants.map(x)
			const key = [master.id, base] as const
			const bearing = editor.silo.getState(
				editor.selectors.leftSideBearing,
				key,
			)
			if (bearing === null) throw new Error(`Missing bearing for ${base}`)
			editor.silo.setState(editor.selectors.leftSideBearing, key, bearing + 24)
			expect(variants.map(x)).toEqual(before.map((value) => value + 24))
			editor.undo(base)
			expect(variants.map(x)).toEqual(before)
		}
	}
}, 30_000)
