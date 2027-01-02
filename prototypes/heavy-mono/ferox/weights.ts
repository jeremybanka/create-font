/**
 * The glyphs of Ferox at every weight that is drawn: 100, 650 and 900. The letters
 * and numbers of the lighter ones are drawings of their own, in `masters.ts`. The
 * rest is made from black by `lighten.ts`, as `adjust.ts` asks for.
 */
import type { Point } from "../geometry.ts"
import { masters, WEIGHTS } from "../masters.ts"
import { ADJUST, type Adjust } from "./adjust.ts"
import { glyphs } from "./glyphs.ts"
import { byHand } from "./hand.ts"
import { apart, type Light, lighten, pinhole } from "./lighten.ts"
import {
	box,
	type Drawing,
	NUDGES,
	type Pair,
	polygons,
	type Use,
} from "./shapes.ts"

export const DRAWN = [100, 650, 900] as const
export type Result = Readonly<{
	contours: readonly (readonly Point[])[]
	uses: readonly Use[]
}>
/** One result for each weight. */
export type Weights = readonly [Result, Result, Result]

const LIGHTER: readonly [Light, Light] = [
	{
		stem: WEIGHTS[100].stem,
		bar: WEIGHTS[100].bar,
		nip: 0,
		sides: [60, 60, 0, 0],
		keep: 0.4,
		dot: 48,
		wall: WEIGHTS[100].stem,
	},
	{
		stem: WEIGHTS[650].stem,
		bar: WEIGHTS[650].bar,
		nip: WEIGHTS[650].nip,
		sides: [30, 30, 0, 0],
		keep: 0.7,
		dot: 20,
		wall: 0,
	},
]

const area = (points: readonly Point[]) =>
	points.reduce((sum, [x, y], index) => {
		const [nx, ny] = points[(index + 1) % points.length]!
		return sum + x * ny - nx * y
	}, 0)

/** Outsides run clockwise and counters counter-clockwise, as black does. */
function wind(outline: readonly (readonly Point[])[], hole: boolean) {
	const turn = area(outline[2]!) < 0 === hole
	return outline.map((points) => (turn ? points.toReversed() : points))
}
const gather = (
	outlines: readonly (readonly (readonly Point[])[])[],
	uses: readonly [readonly Use[], readonly Use[], readonly Use[]],
): Weights => {
	const at = (index: 0 | 1 | 2): Result => ({
		contours: outlines.map((outline) => outline[index]!),
		uses: uses[index],
	})
	return [at(0), at(1), at(2)]
}

const middle = (points: readonly Point[]): Point => {
	const [xs, ys] = ([0, 1] as const).map((axis) =>
		points.map((point) => point[axis]),
	)
	return [
		(Math.min(...xs!) + Math.max(...xs!)) / 2,
		(Math.min(...ys!) + Math.max(...ys!)) / 2,
	]
}
const MASTERED = /^[A-Za-z0-9.]$/
export const mastered = (character: string) => MASTERED.test(character)

/** A letter, a number or the period, stretched by some units on each side. */
export function letter(character: string, left = 0, right = 0): Weights {
	const wide = left > 0 || right > 0
	const { parts, holes } = masters(
		character,
		wide ? { height: 1, x: [-left, 1000 + right], y: [0, 1] } : undefined,
	)
	// black's wide letters are not moved like the others are
	const nudge = wide ? (NUDGES[character] ?? 0) : 0
	const place = (outline: readonly (readonly Point[])[]) => [
		outline[0]!,
		outline[1]!,
		outline[2]!.map(([x, y]): Point => [x - nudge, y]),
	]
	return gather(
		[
			...parts.map((part) => wind(place(part), false)),
			...holes.map((hole) => wind(place(hole), true)),
		],
		[[], [], []],
	)
}

/** Glyphs made of small letters, and what else they have. */
const X = [60, 940] as const
const UPPER = [540, 1212] as const
const LOWER = [-260, 420] as const
const line: Drawing = { parts: [box([110, 890], [110, 336])] }
/** How wide `×` is next to `x`. */
const TIMES = 820 / 940
const SMALL: Readonly<
	Record<string, readonly (readonly [string, number, Pair, Pair?] | Drawing)[]>
> = {
	ordfeminine: [["a", 864, [440, 1152]], line],
	ordmasculine: [["o", 864, [440, 1152]], line],
	multiply: [["x", 864, [32, 832], [90 - 30 * TIMES, 90 + 970 * TIMES]]],
	lnSquare: [
		["l", 1152, UPPER],
		["n", 864, LOWER],
	],
	lineFeedControl: [
		["l", 1152, UPPER],
		["f", 1152, LOWER],
	],
	newlineControl: [
		["n", 864, UPPER],
		["l", 1152, LOWER],
	],
	...Object.fromEntries(
		"zero one two three four five six seven eight nine"
			.split(" ")
			.map((name, digit) => [
				`${name}.dnom`,
				[[String(digit), 1040, [0, 750]]] as const,
			]),
	),
}
/** Both keys, one over the other. */
function keys(): Weights {
	const [sx, sy] = [880 / 1000, 820 / 1180]
	const arrow = byHand("upWhiteArrow", [
		[1 / sx, 1 / sy],
		[0.75 / sx, 0.75 / sy],
	])!
	const place = (outline: readonly (readonly Point[])[]) =>
		outline.map((points) =>
			apart(
				points.map(([x, y]): Point => [
					Math.round(60 + x * sx),
					Math.round(460 + (y + 80) * sy),
				]),
			),
		)
	const { parts, nip } = glyphs["upWhiteArrow_optionKey"]!
	const option = weights(
		"",
		{ parts: parts!.slice(1), ...(nip === undefined ? {} : { nip }) },
		{
			all: { solid: 300 },
			each: [{}, { stem: 150, bar: 130 }],
		},
	)
	const own = gather(
		[
			...arrow.parts.map((part) => wind(place(part), false)),
			...arrow.holes.map((hole) => wind(place(hole), true)),
		],
		[[], [], []],
	)
	const at = (index: 0 | 1 | 2): Result => ({
		contours: [...own[index].contours, ...option[index].contours],
		uses: [],
	})
	return [at(0), at(1), at(2)]
}

function small(name: string): Weights | undefined {
	if (name === "upWhiteArrow_optionKey") return keys()
	const pieces = SMALL[name]?.map((piece) => {
		if ("parts" in piece) return weights("", piece)
		const [character, height, y, x = X] = piece as readonly [
			string,
			number,
			Pair,
			Pair?,
		]
		const { parts, holes } = masters(character, {
			height,
			x,
			y,
			heft: [1, x === X ? 0.8 : 0.95],
		})
		return gather(
			[
				...parts.map((part) => wind(part, false)),
				...holes.map((hole) => wind(hole, true)),
			],
			[[], [], []],
		)
	})
	if (pieces === undefined) return undefined
	const at = (index: 0 | 1 | 2): Result => ({
		contours: pieces.flatMap((piece) => piece[index].contours),
		uses: [],
	})
	return [at(0), at(1), at(2)]
}

/** The body of `i` or `j`, or the dot of `i` in the center of the cell. */
export function piece(name: "idotless" | "jdotless" | "dotaccentcomb") {
	if (name !== "dotaccentcomb") {
		const { parts } = masters(name[0]!)
		return gather([wind(parts[0]!, false)], [[], [], []])
	}
	const { parts, holes } = masters("i")
	const center = parts[1]!.map((dot) => middle(dot)[0])
	const move = (outline: readonly (readonly Point[])[]) =>
		outline.map((points, index) =>
			points.map(([x, y]): Point => [x + 500 - center[index]!, y]),
		)
	return gather(
		[wind(move(parts[1]!), false), wind(move(holes[0]!), true)],
		[[], [], []],
	)
}
/** Every weight of a drawing of black. */
export function weights(
	name: string,
	drawing: Drawing,
	adjust: Adjust = ADJUST[name] ?? {},
): Weights {
	const { parts = [], holes = [], islands = [], uses = [] } = drawing
	const placed = ([0, 1] as const).map((index) =>
		uses.map((use, at): Use => {
			const [dx, dy] = adjust.uses?.[at]?.[index] ?? [0, 0]
			return { ...use, x: (use.x ?? 0) + dx, y: (use.y ?? 0) + dy }
		}),
	)
	const all = [placed[0]!, placed[1]!, uses] as const
	if (parts.length === 0) return gather([], all)
	const letters = small(name)
	if (letters !== undefined) return letters
	const hand = byHand(name)
	if (hand !== undefined) {
		return gather(
			[
				...hand.parts.map((part) => wind(part, false)),
				...hand.holes.map((hole) => wind(hole, true)),
			],
			all,
		)
	}

	const { nip = 30 } = drawing
	const { dots = [] } = adjust
	const black = [...parts, ...holes, ...islands].map(
		(outline) => polygons({ parts: [outline], nip })[0]!,
	)
	const light = adjust.same
		? undefined
		: LIGHTER.map((weight, index) => {
				const own = { ...weight, ...adjust.all, ...adjust.each?.[index] }
				const adjusted = { ...own, dots, nip: (own.nip * nip) / 30 }
				const pieces = adjust.alone
					? each(drawing).map((piece) => lighten(piece, adjusted))
					: [lighten(drawing, adjusted)]
				return [
					...pieces.flatMap((piece) =>
						piece.slice(0, adjust.alone ? 1 : undefined),
					),
					...pieces.flatMap((piece) => (adjust.alone ? piece.slice(1) : [])),
				]
			})
	const isHole = (index: number) =>
		index >= parts.length && index < parts.length + holes.length
	const outlines = black.map((points, index) => {
		return wind(
			[
				...(light?.map((weight) => align(weight[index]!, points)) ?? [
					points,
					points,
				]),
				points,
			].map(apart),
			isHole(index),
		)
	})
	return gather(
		[
			...outlines,
			...dots.map((index) => {
				const outline = outlines[index]!
				const box = [
					[-1, -1],
					[-1, 1],
					[1, 1],
					[1, -1],
				] as const
				return wind(
					outline.map((points, weight) => {
						const center = middle(points)
						if (weight > 0) return pinhole(center, box) as unknown as Point[]
						const wall = LIGHTER[0].wall
						const half = ([0, 1] as const).map(
							(axis) =>
								Math.max(...points.map((point) => point[axis] - center[axis])) -
								wall,
						)
						return box.map(([x, y]): Point => [
							Math.round(center[0] + x * half[0]!),
							Math.round(center[1] + y * half[1]!),
						])
					}),
					true,
				)
			}),
		],
		all,
	)
}

/** The parts of a drawing, each with the counters inside it. */
function each({ parts = [], holes = [], nip = 30 }: Drawing): Drawing[] {
	return parts.map((part) => {
		const [xs, ys] = [part.map(([x]) => x), part.map(([, y]) => y)]
		return {
			parts: [part],
			holes: holes.filter((hole) =>
				hole.every(
					([x, y]) =>
						x > Math.min(...xs) &&
						x < Math.max(...xs) &&
						y > Math.min(...ys) &&
						y < Math.max(...ys),
				),
			),
			nip,
		}
	})
}

/** Turns lighter points around if black's were. */
function align(points: readonly Point[], black: readonly Point[]) {
	return area(points) < 0 === area(black) < 0 ? points : points.toReversed()
}
