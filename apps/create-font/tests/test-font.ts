import { mkdir, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

import { splitEditorFontSource } from "@create-font/source"
import {
	makeGeometricOEditorFont,
	makeGeometricOGlyph,
} from "../../../packages/create-font/states/tests/fixtures/geometric-o.ts"

// A native project for tests that edit the source. Keep its repertoire and
// feature code stable even as the real families gain glyphs and features.
export async function writeTestFont(root: string) {
	const source = makeGeometricOEditorFont()
	const ascii = Array.from({ length: 95 }, (_, index) => {
		const codePoint = 0x20 + index
		const character = String.fromCodePoint(codePoint)
		const name = /[A-Za-z]/u.test(character)
			? character
			: `uni${codePoint.toString(16).padStart(4, "0")}`
		return { codePoint, glyph: makeGeometricOGlyph(`glyph:${name}`, name) }
	})
	const split = splitEditorFontSource(
		{
			...source,
			glyphs: [
				source.glyphs[0]!,
				...ascii.map(({ glyph }) => glyph),
				makeGeometricOGlyph("glyph:f_i", "f_i"),
			],
			cmap: ascii.map(({ codePoint, glyph }) => ({
				codePoint,
				glyphId: glyph.id,
			})),
		},
		{ packageFile: { name: "test-font", private: true } },
	)
	if (!split.ok) throw new Error(split.errors[0].message)
	const files = {
		...split.value,
		"features/index.json": [{ path: "features/layout.fea" }],
	}
	for (const [path, value] of Object.entries(files)) {
		const destination = join(root, path)
		await mkdir(dirname(destination), { recursive: true })
		await writeFile(destination, JSON.stringify(value, null, "\t") + "\n")
	}
	await writeFile(
		join(root, "features/layout.fea"),
		"feature liga {\n  sub f i by f_i;\n} liga;\n",
	)
}
