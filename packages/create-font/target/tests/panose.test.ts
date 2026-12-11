import { describe, expect, it } from "vite-plus/test"

import {
	PANOSE_DIGITS,
	ingestVariableFont,
	panoseBytes,
	panoseFromBytes,
	serializeVariableFont,
	type Panose,
	type VariableFontSource,
} from "../src/index.ts"
import { makeGeometricOFont } from "./fixtures/geometric-o.ts"

function withStyle(
	style: Partial<VariableFontSource["style"]>,
	source = makeGeometricOFont(),
): VariableFontSource {
	return { ...source, style: { ...source.style, ...style } }
}

function table(bytes: Uint8Array, tag: string): DataView {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	for (let index = 0; index < view.getUint16(4); index += 1) {
		const record = 12 + index * 16
		if (String.fromCharCode(...bytes.slice(record, record + 4)) === tag)
			return new DataView(
				bytes.buffer,
				bytes.byteOffset + view.getUint32(record + 8),
				view.getUint32(record + 12),
			)
	}
	throw new Error(`No ${tag} table.`)
}

describe("PANOSE", () => {
	it("numbers each digit by its position in the specification's list", () => {
		expect(panoseBytes(undefined)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
		expect(
			panoseBytes({ familyKind: "latinText", proportion: "monospaced" }),
		).toEqual([2, 0, 0, 9, 0, 0, 0, 0, 0, 0])
		expect(
			panoseBytes({
				familyKind: "latinText",
				serifStyle: "rounded",
				weight: "extraBlack",
				proportion: "oldStyle",
				contrast: "veryHigh",
				strokeVariation: "instantHorizontal",
				armStyle: "nonStraightDoubleSerif",
				letterform: "obliqueSquare",
				midline: "lowSerifed",
				xHeight: "duckingLarge",
			}),
		).toEqual([2, 15, 11, 2, 9, 10, 11, 15, 13, 7])
		expect(
			panoseBytes({
				familyKind: "latinHandWritten",
				toolKind: "wildBrush",
				spacing: "monospaced",
			}),
		).toEqual([3, 9, 0, 3, 0, 0, 0, 0, 0, 0])
		expect(
			panoseBytes({ familyKind: "latinDecorative", serifVariant: "script" }),
		).toEqual([4, 0, 0, 0, 0, 16, 0, 0, 0, 0])
	})

	it("fixes the symbol digits the specification fixes", () => {
		expect(panoseBytes({ familyKind: "latinSymbol", kind: "music" })).toEqual([
			5, 6, 1, 0, 1, 0, 0, 0, 0, 0,
		])
	})

	it("names every defined byte and rejects the rest", () => {
		for (const [familyKind, digits] of Object.entries(PANOSE_DIGITS)) {
			for (const [digit, names] of Object.entries(digits)) {
				for (const name of names) {
					const panose = { familyKind, [digit]: name } as Panose
					const named = panoseFromBytes(panoseBytes(panose))
					expect(panoseBytes(named)).toEqual(panoseBytes(panose))
				}
			}
		}
		expect(panoseFromBytes([2, 0, 0, 10, 0, 0, 0, 0, 0, 0])).toBeUndefined()
		expect(panoseFromBytes([6, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toBeUndefined()
		expect(panoseFromBytes([2, 0, 0, 9])).toBeUndefined()
		// Latin Symbol's weight and aspect-ratio-and-contrast are fixed at 1.
		expect(panoseFromBytes([5, 6, 255, 0, 255, 0, 0, 0, 0, 0])).toBeUndefined()
		expect(panoseFromBytes([5, 6, 0, 0, 1, 0, 0, 0, 0, 0])).toBeUndefined()
		expect(panoseFromBytes([5, 6, 1, 0, 1, 0, 0, 0, 0, 0])).toEqual({
			familyKind: "latinSymbol",
			kind: "music",
		})
		expect(panoseFromBytes([2, 0, 0, 9, 0, 0, 0, 0, 0, 0])).toEqual({
			familyKind: "latinText",
			proportion: "monospaced",
		})
	})

	it("fills in the spacing digit of a monospaced font", () => {
		const monospaced = { monospaced: true }
		expect(panoseBytes(undefined, monospaced)).toEqual([
			2, 0, 0, 9, 0, 0, 0, 0, 0, 0,
		])
		expect(
			panoseBytes({ familyKind: "latinText", weight: "medium" }, monospaced),
		).toEqual([2, 0, 6, 9, 0, 0, 0, 0, 0, 0])
		expect(panoseBytes({ familyKind: "latinHandWritten" }, monospaced)).toEqual(
			[3, 0, 0, 3, 0, 0, 0, 0, 0, 0],
		)
		expect(panoseBytes({ familyKind: "latinDecorative" }, monospaced)).toEqual([
			4, 0, 0, 9, 0, 0, 0, 0, 0, 0,
		])
		expect(panoseBytes({ familyKind: "latinSymbol" }, monospaced)).toEqual([
			5, 0, 1, 3, 1, 0, 0, 0, 0, 0,
		])
	})

	it("writes monospaced to post.isFixedPitch and PANOSE to OS/2", () => {
		const result = ingestVariableFont(withStyle({ monospaced: true }))
		if (!result.ok) throw new Error(JSON.stringify(result.errors))
		expect(result.warnings.map((warning) => warning.code)).not.toContain(
			"style.monospaced_width",
		)
		const bytes = serializeVariableFont(result.value)
		const os2 = table(bytes, "OS/2")
		expect(
			Array.from({ length: 10 }, (_, index) => os2.getUint8(32 + index)),
		).toEqual([2, 0, 0, 9, 0, 0, 0, 0, 0, 0])
		expect(table(bytes, "post").getUint32(12)).toBe(1)
	})

	it("leaves both unset by default", () => {
		const result = ingestVariableFont(makeGeometricOFont())
		if (!result.ok) throw new Error(JSON.stringify(result.errors))
		const bytes = serializeVariableFont(result.value)
		expect(table(bytes, "OS/2").getUint8(32)).toBe(0)
		expect(table(bytes, "OS/2").getUint8(35)).toBe(0)
		expect(table(bytes, "post").getUint32(12)).toBe(0)
	})

	it("rejects names outside the family kind's list", () => {
		const result = ingestVariableFont(
			withStyle({
				panose: {
					familyKind: "latinText",
					proportion: "proportionalSpaced",
				} as unknown as Panose,
			}),
		)
		expect(result.ok).toBe(false)
		if (result.ok) return
		expect(result.errors).toContainEqual(
			expect.objectContaining({
				code: "style.panose",
				path: "$.style.panose.proportion",
			}),
		)
	})

	it("keeps PANOSE's spacing in step with monospaced", () => {
		const errorsOf = (style: Partial<VariableFontSource["style"]>) => {
			const result = ingestVariableFont(withStyle(style))
			return result.ok
				? []
				: result.errors.map(({ code, path }) => `${code} ${path}`)
		}
		expect(
			errorsOf({
				panose: { familyKind: "latinText", proportion: "monospaced" },
			}),
		).toEqual(["style.monospaced $.style.panose.proportion"])
		expect(
			errorsOf({
				monospaced: true,
				panose: { familyKind: "latinText", proportion: "modern" },
			}),
		).toEqual(["style.monospaced $.style.panose.proportion"])
		expect(
			errorsOf({ monospaced: true, panose: { familyKind: "any" } }),
		).toEqual(["style.monospaced $.style.panose.familyKind"])
		expect(
			errorsOf({
				monospaced: true,
				panose: { familyKind: "latinText", proportion: "monospaced" },
			}),
		).toEqual([])
	})

	it("warns when a glyph's width varies unlike the others", () => {
		const source = makeGeometricOFont()
		const [notdef, o] = source.glyphs
		const wider = {
			...o!,
			name: "A",
			variations: o!.variations.map((variation) => ({
				...variation,
				deltas: {
					...variation.deltas,
					phantom: { ...variation.deltas.phantom, right: 350 },
				},
			})),
		}
		const result = ingestVariableFont(
			withStyle(
				{ monospaced: true },
				{ ...source, glyphs: [notdef!, o!, wider] },
			),
		)
		if (!result.ok) throw new Error(JSON.stringify(result.errors))
		expect(result.warnings).toContainEqual(
			expect.objectContaining({
				code: "style.monospaced_width",
				message: expect.stringContaining("A changes by 350"),
			}),
		)
	})

	it("allows every glyph's width to vary alike", () => {
		const source = makeGeometricOFont()
		const widen = (glyph: (typeof source.glyphs)[number]) => ({
			...glyph,
			variations: glyph.variations.map((variation) => ({
				...variation,
				deltas: {
					...variation.deltas,
					phantom: { ...variation.deltas.phantom, right: 200 },
				},
			})),
		})
		const result = ingestVariableFont(
			withStyle(
				{ monospaced: true },
				{ ...source, glyphs: source.glyphs.map(widen) },
			),
		)
		if (!result.ok) throw new Error(JSON.stringify(result.errors))
		expect(result.warnings.map((warning) => warning.code)).not.toContain(
			"style.monospaced_width",
		)
	})

	it("warns when a monospaced font has a glyph of another width", () => {
		const source = makeGeometricOFont()
		const [notdef, o] = source.glyphs
		const result = ingestVariableFont(
			withStyle(
				{ monospaced: true },
				{
					...source,
					glyphs: [notdef!, { ...o!, name: "ij", advanceWidth: 2000 }],
				},
			),
		)
		if (!result.ok) throw new Error(JSON.stringify(result.errors))
		expect(result.warnings).toContainEqual(
			expect.objectContaining({
				code: "style.monospaced_width",
				message: expect.stringContaining("ij is 2000"),
			}),
		)
	})
})
