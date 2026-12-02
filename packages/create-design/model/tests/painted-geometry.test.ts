import { DEFAULT_DESIGN_STROKE_STYLE } from "@create-design/source"
import { describe, expect, it } from "vite-plus/test"

import {
	objectFillContainsPoint,
	objectStrokeDistance,
	projectDesignAlignedStroke,
	visibleObjectBounds,
} from "../src/painted-geometry.ts"
import type { DesignObject, DesignStroke } from "@create-design/source"

const path = (
	points: readonly { readonly x: number; readonly y: number }[],
	stroke: Partial<DesignStroke> = {},
	closed = false,
): DesignObject => ({
	id: "object:stroke",
	name: "Stroke",
	geometry: {
		kind: "path",
		contours: [
			{
				id: "contour:stroke",
				closed,
				points: points.map((point, index) => ({
					id: `point:stroke:${index}`,
					...point,
				})),
			},
		],
	},
	transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
	appearance: {
		stroke: {
			...DEFAULT_DESIGN_STROKE_STYLE,
			swatchId: "swatch:ink",
			width: 10,
			...stroke,
		},
	},
})

describe("painted design geometry", () => {
	it("measures both sides of a compound stroke after a nonuniform transform", () => {
		const contour = (id: string, min: number, max: number) => ({
			id,
			closed: true,
			points: [
				[min, min],
				[max, min],
				[max, max],
				[min, max],
			].map(([x, y], index) => ({
				id: `${id}:${index}`,
				x: x!,
				y: y!,
			})),
		})
		const outer = contour("outer", 0, 20)
		const hole = contour("hole", 6, 14)
		const compound = (
			alignment: "inside" | "outside",
			fillRule: "evenodd" | "nonzero",
			counter = hole,
		): DesignObject => ({
			...path([]),
			geometry: { kind: "path", fillRule, contours: [outer, counter] },
			transform: { a: 2, b: 0, c: 0, d: 3, e: 40, f: 30 },
			appearance: {
				stroke: { ...path([]).appearance.stroke!, width: 2, alignment },
			},
		})
		const probe = (object: DesignObject, x: number, y: number) =>
			objectStrokeDistance(object, { x: 2 * x + 40, y: 3 * y + 30 })
		for (const fillRule of ["evenodd", "nonzero"] as const) {
			const counter =
				fillRule === "evenodd"
					? hole
					: { ...hole, points: hole.points.toReversed() }
			const outside = compound("outside", fillRule, counter)
			expect(visibleObjectBounds(outside)).toEqual({
				minX: 36,
				minY: 24,
				maxX: 84,
				maxY: 96,
			})
			expect(probe(outside, -1.9, -1.9)).toBe(0)
			expect(probe(outside, 1, 10)).toBeGreaterThan(0)
			expect(probe(outside, 7, 10)).toBe(0)
			expect(probe(outside, 10, 10)).toBeGreaterThan(0)
			const inside = compound("inside", fillRule, counter)
			expect(visibleObjectBounds(inside)).toEqual({
				minX: 40,
				minY: 30,
				maxX: 80,
				maxY: 90,
			})
			expect(probe(inside, -1, 10)).toBeGreaterThan(0)
			expect(probe(inside, 1, 10)).toBe(0)
			expect(probe(inside, 5, 10)).toBe(0)
			expect(probe(inside, 7, 10)).toBeGreaterThan(0)
		}
		expect(probe(compound("inside", "nonzero"), 5, 10)).toBeGreaterThan(0)
	})

	it("keeps an inside miter within the finite offsets of short incident segments", () => {
		const shape = path(
			[
				{ x: 0, y: 0 },
				{ x: 1, y: 0 },
				{ x: 20, y: -10 },
				{ x: 20, y: 20 },
				{ x: -4, y: 20 },
				{ x: 0, y: 1 },
			],
			{ alignment: "inside", width: 10, miterLimit: 4 },
			true,
		)
		expect(objectStrokeDistance(shape, { x: 9, y: 9 })).toBeGreaterThan(0)
		expect(objectStrokeDistance(shape, { x: 0.5, y: 0.5 })).toBe(0)
	})

	it("preserves authored dash start and direction on unaffected compound contours", () => {
		const contour = (
			id: string,
			points: readonly (readonly [number, number])[],
		) => ({
			id,
			closed: true,
			points: points.map(([x, y], index) => ({ id: `${id}:${index}`, x, y })),
		})
		const unaffected = contour("unaffected", [
			[26, 0],
			[26, 6],
			[20, 6],
			[20, 0],
		])
		const front = contour("front", [
			[0, 0],
			[6, 0],
			[6, 6],
			[0, 6],
		])
		const back = contour("back", [
			[3, 0],
			[9, 0],
			[9, 6],
			[3, 6],
		])
		const base = path([], { alignment: "outside", width: 1, dashArray: [2, 2] })
		for (const contours of [[unaffected], [unaffected, front, back]]) {
			const shape: DesignObject = {
				...base,
				geometry: { kind: "path", fillRule: "nonzero", contours },
			}
			expect(objectStrokeDistance(shape, { x: 20.5, y: -0.5 })).toBeGreaterThan(
				0,
			)
			expect(objectStrokeDistance(shape, { x: 22.5, y: -0.5 })).toBe(0)
		}
	})

	it("preserves dash placement on closed paths and falls back to centered strokes on open ones", () => {
		const points = [
			{ x: 0, y: 0 },
			{ x: 20, y: 0 },
			{ x: 20, y: 20 },
			{ x: 0, y: 20 },
		]
		const dashed = path(
			points,
			{ alignment: "outside", width: 2, dashArray: [4, 4] },
			true,
		)
		expect(objectStrokeDistance(dashed, { x: 2, y: -1 })).toBe(0)
		expect(objectStrokeDistance(dashed, { x: 6, y: -1 })).toBeGreaterThan(0)
		const dotted = path(
			points,
			{ alignment: "outside", width: 1, dashArray: [0, 4], cap: "round" },
			true,
		)
		expect(objectStrokeDistance(dotted, { x: 4, y: -0.5 })).toBe(0)
		expect(objectStrokeDistance(dotted, { x: 6, y: -0.5 })).toBeGreaterThan(0)
		const open = path(points, { alignment: "outside", width: 2 })
		expect(projectDesignAlignedStroke(open)).toBeNull()
		expect(visibleObjectBounds(open)).toEqual(
			visibleObjectBounds(path(points, { width: 2 })),
		)
	})

	it("uses the transformed artboard rectangle for an unpainted live link", () => {
		const link: DesignObject = {
			id: "object:link",
			name: "Linked mark",
			geometry: {
				kind: "artboard-link",
				projectId: "brand",
				artboardId: "artboard:mark",
				width: 80,
				height: 40,
			},
			transform: { a: 2, b: 0, c: 0, d: 2, e: 30, f: 50 },
			appearance: {},
		}
		expect(visibleObjectBounds(link)).toEqual({
			minX: 30,
			minY: 50,
			maxX: 190,
			maxY: 130,
		})
	})

	it("treats an open subpath as implicitly closed for fill paint", () => {
		const triangle = path([
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
			{ x: 0, y: 10 },
		])
		const filled = {
			...triangle,
			appearance: { fill: { swatchId: "swatch:ink" } },
		}
		expect(objectFillContainsPoint(filled, { x: 2, y: 2 })).toBe(true)
		expect(objectFillContainsPoint(filled, { x: 9, y: 9 })).toBe(false)
	})

	it("honors authored nonzero and even-odd fill rules", () => {
		const rectangle = (id: string, min: number, max: number) => ({
			id,
			closed: true,
			points: [
				{ id: `${id}:0`, x: min, y: min },
				{ id: `${id}:1`, x: max, y: min },
				{ id: `${id}:2`, x: max, y: max },
				{ id: `${id}:3`, x: min, y: max },
			],
		})
		const base: DesignObject = {
			...path([]),
			geometry: {
				kind: "path",
				fillRule: "evenodd",
				contours: [rectangle("outer", 0, 20), rectangle("inner", 5, 15)],
			},
			appearance: { fill: { swatchId: "swatch:ink" } },
		}
		expect(objectFillContainsPoint(base, { x: 10, y: 10 })).toBe(false)
		const geometry = base.geometry
		if (geometry.kind !== "path") throw new Error("Expected path fixture.")
		expect(
			objectFillContainsPoint(
				{ ...base, geometry: { ...geometry, fillRule: "nonzero" } },
				{ x: 10, y: 10 },
			),
		).toBe(true)
	})

	it("includes authored open-path caps in bounds and hit testing", () => {
		const butt = path([
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
		])
		const round = path(
			[
				{ x: 0, y: 0 },
				{ x: 10, y: 0 },
			],
			{ cap: "round" },
		)
		const square = path(
			[
				{ x: 0, y: 0 },
				{ x: 10, y: 0 },
			],
			{ cap: "square" },
		)
		expect(visibleObjectBounds(butt)).toEqual({
			minX: 0,
			minY: -5,
			maxX: 10,
			maxY: 5,
		})
		expect(visibleObjectBounds(round)).toEqual({
			minX: -5,
			minY: -5,
			maxX: 15,
			maxY: 5,
		})
		expect(visibleObjectBounds(square)).toEqual(visibleObjectBounds(round))
		expect(objectStrokeDistance(square, { x: -4.5, y: 4.5 })).toBe(0)
		expect(objectStrokeDistance(round, { x: -4.5, y: 4.5 })).toBeGreaterThan(0)
	})

	it("distinguishes miter joins from bevels and honors the miter limit", () => {
		const points = [
			{ x: 0, y: 10 },
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
		]
		const miter = path(points, { width: 4, join: "miter", miterLimit: 4 })
		const bevel = path(points, { width: 4, join: "bevel" })
		const round = path(points, { width: 4, join: "round" })
		const limited = path(points, {
			width: 4,
			join: "miter",
			miterLimit: 1,
		})
		expect(objectStrokeDistance(miter, { x: -1.75, y: -1.75 })).toBe(0)
		expect(objectStrokeDistance(bevel, { x: -1.75, y: -1.75 })).toBeGreaterThan(
			0,
		)
		expect(objectStrokeDistance(round, { x: -1.4, y: -1.4 })).toBe(0)
		expect(objectStrokeDistance(bevel, { x: -1.4, y: -1.4 })).toBeGreaterThan(0)
		expect(objectStrokeDistance(limited, { x: -1.75, y: -1.75 })).toBe(
			objectStrokeDistance(bevel, { x: -1.75, y: -1.75 }),
		)
	})

	it("excludes dash gaps and zero-width or degenerate strokes", () => {
		const dashed = path(
			[
				{ x: 0, y: 0 },
				{ x: 20, y: 0 },
			],
			{ width: 2, dashArray: [4, 4] },
		)
		expect(objectStrokeDistance(dashed, { x: 2, y: 0 })).toBe(0)
		expect(objectStrokeDistance(dashed, { x: 6, y: 0 })).toBeGreaterThan(0)
		const translated = {
			...dashed,
			transform: { ...dashed.transform, e: 100, f: 30 },
		}
		expect(objectStrokeDistance(translated, { x: 102, y: 30 })).toBe(0)
		expect(objectStrokeDistance(translated, { x: 106, y: 30 })).toBeGreaterThan(
			0,
		)
		expect(visibleObjectBounds(path([{ x: 0, y: 0 }]))).toBeNull()
		expect(
			visibleObjectBounds(
				path(
					[
						{ x: 0, y: 0 },
						{ x: 20, y: 0 },
					],
					{ width: 0 },
				),
			),
		).toBeNull()
	})
})
