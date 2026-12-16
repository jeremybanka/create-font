import { describe, test, expect } from "vite-plus/test"
import {
	CREATE_CUBIC_FONT_FORMAT,
	ingestVariableFont,
	serializeVariableFont,
	type VariableFontSource,
	type PointSource,
} from "@create-font/target"
import { makeGeometricOFont } from "../../target/tests/fixtures/geometric-o.ts"
import { createFontService } from "../src/index.ts"

const point = (x: number, y: number, onCurve = true) => ({ x, y, onCurve })
// The left stem widens from x=200 to x=400. At half weight the stems
// overlap by 20 units. The last pair of handles closes back to the start.
function stems(t: number) {
	const left = 40 + 24 * t
	const right = 200 + 200 * t
	return [
		[
			point(left, 0),
			point(right, 0),
			point(right, 400),
			point(left, 400),
			point(left, 310 - 40 * t, false),
			point(left, 80 + 20 * t, false),
		],
		[point(280, 0), point(480, 0), point(480, 400), point(280, 400)],
	]
}
function source(): VariableFontSource {
	const base = makeGeometricOFont()
	const contours = stems(0)
	const black = stems(1).flat()
	const empty = {
		...base.glyphs[0]!,
		contours: [],
		variations: [],
		leftSideBearing: 0,
	}
	const deltas = contours
		.flat()
		.map(({ x, y }, i) => ({ x: black[i]!.x - x, y: black[i]!.y - y }))
	return {
		...base,
		format: CREATE_CUBIC_FONT_FORMAT,
		metadata: { ...base.metadata, unitsPerEm: 2048 },
		axes: [
			{
				...base.axes[0]!,
				map: [
					{ from: -1, to: -1 },
					{ from: 0, to: 0 },
					{ from: 0.25, to: 0.5 },
					{ from: 1, to: 1 },
				],
			},
		],
		glyphs: [
			empty,
			{
				...base.glyphs[1]!,
				advanceWidth: 600,
				leftSideBearing: 40,
				contours,
				variations: [
					{
						region: { peak: { wght: 1 } },
						deltas: {
							points: deltas,
							phantom: { left: 0, right: 120, top: 0, bottom: 0 },
						},
					},
				],
			},
			{
				...empty,
				name: "space",
				advanceWidth: 240,
				variations: [
					{
						region: { peak: { wght: 1 } },
						deltas: {
							points: [],
							phantom: { left: 0, right: -40, top: 0, bottom: 0 },
						},
					},
				],
			},
		],
		cmap: [...base.cmap, { codePoint: 32, glyph: 2 }],
		kerning: [{ left: 1, right: 1, value: -30 }],
	}
}

function register(data: VariableFontSource) {
	const ingested = ingestVariableFont(data)
	if (!ingested.ok) throw new Error(JSON.stringify(ingested.errors))
	const bytes = serializeVariableFont(ingested.value)
	const service = createFontService()
	const result = service.registerFont(
		{ source: "fixture", family: "Stems", revision: 1 },
		bytes,
	)
	if (!result.value) throw new Error(JSON.stringify(result.diagnostics))
	return { service, font: result.value.identity }
}

describe("HarfBuzz reads CFF2", () => {
	test.each([
		[100, 0],
		[300, 0.5],
		[900, 1],
	] as const)(
		"interpolates closing handles, overlapping stems and metrics at %i",
		(wght, t) => {
			const { service, font } = register(source())
			const variations = { wght }
			const outline = service.outline({ font, glyphId: 1, variations }).value!
			const [first, second] = stems(t) as [PointSource[], PointSource[]]
			expect(outline.bounds?.x).toBe(first[0]!.x)
			expect(outline.bounds?.width).toBe(480 - first[0]!.x)
			expect(outline.commands.filter((c) => c.type === "M")).toEqual(
				[first[0]!, second[0]!].map(({ x, y }) => ({ type: "M", x, y })),
			)
			expect(outline.commands).toContainEqual({
				type: "L",
				x: first[1]!.x,
				y: 0,
			})
			expect(outline.commands).toContainEqual({
				type: "C",
				c1x: first[4]!.x,
				c1y: first[4]!.y,
				c2x: first[5]!.x,
				c2y: first[5]!.y,
				x: first[0]!.x,
				y: 0,
			})
			expect(
				service
					.shape({ font, text: "OO ", variations })
					.value?.glyphs.map((g) => g.xAdvance),
			).toEqual([570 + 120 * t, 600 + 120 * t, 240 - 40 * t])
			expect(
				service.outline({ font, glyphId: 2, variations }).value?.commands,
			).toEqual([])
		},
	)
	test("splits a large blend without losing fractional handles", () => {
		const base = source()
		const glyph = base.glyphs[1]!
		// 128 active regions would take 775 operands for a single six-value blend.
		const variations = Array.from({ length: 128 }, (_, index) => ({
			region: { peak: { wght: (index + 1) / 128 } },
			deltas: {
				points: glyph.contours
					.flat()
					.map((_, i) => ({ x: i === 4 ? 1.5 : 0, y: i === 5 ? -2.25 : 0 })),
				phantom: { left: 0, right: 0, top: 0, bottom: 0 },
			},
		}))
		const { service, font } = register({
			...base,
			glyphs: [base.glyphs[0]!, { ...glyph, variations }, base.glyphs[2]!],
		})
		const commands = service.outline({
			font,
			glyphId: 1,
			variations: { wght: 900 },
		}).value?.commands
		expect(commands).toContainEqual({
			type: "C",
			c1x: 41.5,
			c1y: 310,
			c2x: 40,
			c2y: 77.75,
			x: 40,
			y: 0,
		})
	})
	test("selects distinct region lists and multiplies axis supports", () => {
		const base = source()
		const glyphs = base.glyphs.map((g) => ({
			...g,
			variations: g.variations.map((v) => ({
				...v,
				region: { peak: { wght: 1, wdth: 0 } },
			})),
		}))
		const glyph = glyphs[1]!
		const variation = glyph.variations[0]!
		const withWidth = {
			...glyph,
			name: "A",
			variations: [
				variation,
				{
					...variation,
					region: {
						start: { wght: 0, wdth: 0 },
						peak: { wght: 0.5, wdth: 1 },
						end: { wght: 1, wdth: 1 },
					},
				},
			],
		}
		const { service, font } = register({
			...base,
			axes: [
				...base.axes,
				{ name: "Width", tag: "wdth", min: 100, default: 100, max: 200 },
			],
			instances: [],
			glyphs: [...glyphs, withWidth],
			cmap: [...base.cmap, { codePoint: 65, glyph: 3 }],
		})
		const variations = { wght: 300, wdth: 150 }
		expect(
			service.outline({ font, glyphId: 3, variations }).value?.bounds?.x,
		).toBe(64)
		expect(
			service
				.shape({ font, text: "OA", variations })
				.value?.glyphs.map((g) => g.xAdvance),
		).toEqual([660, 720])
	})
})
