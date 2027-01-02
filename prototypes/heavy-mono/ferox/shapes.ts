import { draft21 } from "../draft-21.ts"
import { contours, type Mark, type Point, type Vertex } from "../geometry.ts"

/** Another glyph, scaled, then turned by 0, 90, 180 or 270°, then moved. */
export interface Use {
	readonly glyph: string
	readonly x?: number
	readonly y?: number
	readonly scaleX?: number
	readonly scaleY?: number
	readonly angle?: number
}
export interface Drawing extends Partial<Mark> {
	readonly uses?: readonly Use[]
	/** Smaller characters get smaller nips. */
	readonly nip?: number
}
export type Drawings = Readonly<Record<string, Drawing>>
export type Shape = readonly Vertex[]
export type Pair = readonly [number, number]

export const CAP = 1040
export const X = 864
export const TOP = 1152
export const BOTTOM = -280
/** The height that arrows, dashes and operators are centered on. */
export const AXIS = 432
/** The dash of the hyphen, and the two bars of the equals sign. */
export const DASH = [272, 592] as const
export const LOWER = [30, 350] as const
export const UPPER = [514, 834] as const
/** Joined shapes overlap the next cell by this much. */
export const JOIN = 10

export const one = (part: Shape, ...holes: Shape[]): Drawing => ({
	parts: [part],
	holes,
})
export const several = (...parts: Shape[]): Drawing => ({ parts })
export const use = (
	glyph: string,
	x = 0,
	y = 0,
	more: Partial<Use> = {},
): Drawing => ({ uses: [{ glyph, x, y, ...more }] })

/** A box with one cut, or one for each corner from the bottom left, clockwise. */
export const box = (
	[left, right]: Pair,
	[bottom, top]: Pair,
	cut?: number | readonly [number, number, number, number],
): Vertex[] =>
	(
		[
			[left, bottom],
			[left, top],
			[right, top],
			[right, bottom],
		] as const
	).map(([x, y], index): Vertex => {
		const c = typeof cut === "object" ? cut[index]! : cut
		return c === undefined ? [x, y] : [x, y, c]
	})

/** A bar that runs into its neighbors on the sides where it is flat. */
export const bar = (
	[left, right]: Pair,
	[bottom, top]: Pair,
	nip = 30,
): Vertex[] => {
	const l = left < 0 ? 0 : nip
	const r = right > 1000 ? 0 : nip
	return box([left, right], [bottom, top], [l, l, r, r])
}

export const map = (
	shape: Shape,
	to: (x: number, y: number) => Pair,
	scale = 1,
): Vertex[] =>
	shape.map(([x, y, cut]): Vertex => {
		const [tx, ty] = to(x, y).map(Math.round) as [number, number]
		return cut === undefined ? [tx, ty] : [tx, ty, Math.round(cut * scale)]
	})
export const every = (
	drawing: Drawing,
	to: (shape: Shape) => Vertex[],
): Drawing => ({
	...drawing,
	parts: (drawing.parts ?? []).map(to),
	holes: (drawing.holes ?? []).map(to),
	islands: (drawing.islands ?? []).map(to),
})
export const mirror = (shape: Shape) => map(shape, (x, y) => [1000 - x, y])
export const flip = (shape: Shape, axis = AXIS) =>
	map(shape, (x, y) => [x, 2 * axis - y])
export const turn = (shape: Shape, axis = AXIS) => flip(mirror(shape), axis)
export const shift = (shape: Shape, dx: number, dy = 0) =>
	map(shape, (x, y) => [x + dx, y + dy])

/**
 * Letters that are open or cut on one side only look off center in their cell.
 * These move by a few units, so that the white on both sides is more alike.
 */
export const NUDGES: Readonly<Record<string, number>> = {
	B: 10,
	D: 10,
	E: 10,
	F: 15,
	G: -10,
	L: 10,
	P: 15,
	"5": 10,
}

/** The drawing of a character in draft 21, with counters as holes. */
export function drawn(character: string): Drawing {
	const nudge = NUDGES[character]
	const drawing = original(character)
	return nudge === undefined
		? drawing
		: every(drawing, (shape) => shift(shape, nudge))
}
export function original(character: string): Drawing {
	const mark = draft21.marks?.[character]
	if (mark !== undefined) return mark
	const outline = draft21.outlines[character]
	if (outline === undefined) throw new Error(`No drawing for "${character}"`)
	const counter = draft21.counters["cut"]?.[character]
	const dot = draft21.dots?.[character]
	return {
		parts: dot === undefined ? [outline] : [outline, dot],
		holes: counter !== undefined && "slot" in counter ? [counter.slot] : [],
	}
}
export const outline = (character: string): Shape => drawn(character).parts![0]!

/** Fits a drawing from one box into another, keeping its cuts at 45°. */
export function fit(
	drawing: Drawing,
	from: readonly [x: Pair, y: Pair],
	to: readonly [x: Pair, y: Pair],
): Drawing {
	const sx = (to[0][1] - to[0][0]) / (from[0][1] - from[0][0])
	const sy = (to[1][1] - to[1][0]) / (from[1][1] - from[1][0])
	const scale = Math.min(sx, sy)
	return {
		...every(drawing, (shape) =>
			map(
				shape,
				(x, y) => [
					to[0][0] + (x - from[0][0]) * sx,
					to[1][0] + (y - from[1][0]) * sy,
				],
				scale,
			),
		),
		nip: Math.round(30 * scale),
	}
}
/** Widens a drawing on each side. */
export const widen = (drawing: Drawing, left: number, right: number) => ({
	...fit(
		drawing,
		[
			[0, 1000],
			[0, 1],
		],
		[
			[-left, 1000 + right],
			[0, 1],
		],
	),
	nip: 30,
})
/** Draws several drawings in one glyph. */
export const together = (...drawings: Drawing[]): Drawing => ({
	parts: drawings.flatMap((d) => d.parts ?? []),
	holes: drawings.flatMap((d) => d.holes ?? []),
	islands: drawings.flatMap((d) => d.islands ?? []),
	uses: drawings.flatMap((d) => d.uses ?? []),
	nip: Math.min(...drawings.map((d) => d.nip ?? 30)),
})

export function polygons(drawing: Drawing): readonly (readonly Point[])[] {
	const { parts = [], holes = [], islands = [], nip = 30 } = drawing
	const draft = {
		nip,
		outlines: {},
		marks: { it: { parts, holes, islands } },
		counters: {},
	}
	return contours(draft, "it", "cut").map((contour) => {
		if (contour.kind !== "polygon") throw new Error("Expected a polygon")
		return contour.points
	})
}
