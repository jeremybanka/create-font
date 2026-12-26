/**
 * The capitals and numbers of the lighter masters in `masters.ts`. They have the
 * same strokes as the lowercase, on the skeletons of black.
 */
import type { Vertex } from "./geometry.ts"
import type { Letter, Light, Weight } from "./masters.ts"

type Sides = Readonly<Record<string, readonly [number, number]>>

/** Left and right sidebearings, between Theia's and black's. */
const SIDES: Readonly<Record<"light" | "middle", Sides>> = {
	light: {
		A: [90, 90],
		B: [158, 112],
		C: [85, 88],
		D: [155, 95],
		E: [175, 115],
		F: [195, 110],
		G: [78, 105],
		H: [150, 150],
		I: [140, 140],
		J: [125, 95],
		K: [155, 50],
		L: [190, 110],
		M: [105, 105],
		N: [140, 140],
		O: [84, 84],
		P: [158, 84],
		Q: [84, 84],
		R: [156, 62],
		S: [105, 108],
		T: [60, 60],
		U: [145, 145],
		V: [110, 80],
		W: [80, 66],
		X: [62, 62],
		Y: [60, 60],
		Z: [110, 110],
		0: [84, 84],
		1: [122, 100],
		2: [84, 110],
		3: [84, 100],
		4: [40, 36],
		5: [125, 105],
		6: [100, 88],
		7: [90, 64],
		8: [104, 104],
		9: [88, 100],
	},
	middle: {
		A: [74, 74],
		B: [122, 78],
		C: [56, 74],
		D: [122, 70],
		E: [130, 92],
		F: [140, 82],
		G: [50, 82],
		H: [122, 122],
		I: [108, 108],
		J: [98, 88],
		K: [116, 40],
		L: [146, 78],
		M: [88, 88],
		N: [112, 112],
		O: [60, 60],
		P: [122, 64],
		Q: [60, 60],
		R: [118, 52],
		S: [74, 74],
		T: [50, 50],
		U: [116, 116],
		V: [96, 52],
		W: [76, 54],
		X: [40, 40],
		Y: [34, 34],
		Z: [78, 78],
		0: [60, 60],
		1: [108, 78],
		2: [62, 74],
		3: [66, 74],
		4: [34, 32],
		5: [100, 70],
		6: [70, 66],
		7: [66, 56],
		8: [72, 72],
		9: [66, 70],
	},
}

const TOP = 1040

/** What the letters need besides the weight itself. */
export interface Pen {
	/** What a diagonal stroke covers of a horizontal or vertical line. */
	readonly across: number
	readonly inside: (cut: number) => number
	readonly fit: (cut: number, room: number) => number
	readonly v: (letter: string, top: number) => Letter
	readonly w: (letter: string, top: number) => Letter
	readonly m: (letter: string, top: number, leg: number) => Letter
	readonly dot: (
		center: number,
		bottom: number,
		size: readonly [number, number],
	) => { readonly part: Vertex[]; readonly hole: Vertex[] }
}

export function sides(weight: Weight): Sides {
	return weight.hollow ? SIDES.light : SIDES.middle
}

/** Extra points on black's outlines, as in `FOLDS` of `masters.ts`. */
export const FOLDS: Readonly<Record<string, readonly [number, Vertex][]>> = {
	G: [
		[6, [550, 450, 0]],
		[6, [550, 450, 0]],
	],
	Q: [
		[8, [700, -200, 0]],
		[9, [500, 0, 0]],
	],
	X: [
		[6, [260, 1040, 0]],
		[9, [740, 1040, 0]],
		[16, [740, 0, 0]],
		[19, [260, 0, 0]],
	],
	Z: [
		[3, [518, 298, 0]],
		[8, [482, 742, 0]],
	],
	1: [[4, [321, 600, 0]]],
}

export function capitals(weight: Weight, pen: Pen): Record<string, Letter> {
	const { stem: v, bar: h, round, turn } = weight
	const { across, inside, fit, dot } = pen
	const bend = across - v
	const light = weight.hollow
	const edges = (letter: string) => {
		const [left, right] = sides(weight)[letter]!
		return [left, 1000 - right] as const
	}
	/** The bottom and top of a horizontal stroke. */
	const bar = (center: number) => [center - h / 2, center + h / 2] as const
	/** Cuts of bowls, a little smaller than those of `O`. */
	const bowl = light ? 200 : 220
	/** The height of the counters between three bars. */
	const gap = (TOP - 3 * h) / 2
	const inner = (cut: number) => fit(inside(cut), gap)
	/** A cut along a diagonal that starts this far above or below a bar. */
	const along = (reach: number) => fit(reach + bend - h / 2, gap)

	function A(): Letter {
		const [l, r] = edges("A")
		const [low, high] = bar(345)
		return {
			parts: [
				[
					[l, 0],
					[l, TOP, round],
					[r, TOP, round],
					[r, 0],
					[r - v, 0],
					[r - v, low],
					[l + v, low],
					[l + v, 0],
				],
			],
			holes: [
				[
					[l + v, high],
					[l + v, TOP - h, inside(round)],
					[r - v, TOP - h, inside(round)],
					[r - v, high],
				],
			],
		}
	}

	/** Half the height of the notch in a waist, which closes at 100. */
	const notch = light ? 0 : 15
	/** The right side of `B`, `3` and `8`, down from the top. */
	const waist = (
		top: number,
		bottom: number,
		depth: number,
		cut: number,
	): Light[] => {
		const at = top - depth
		return [
			[top, TOP, cut],
			[top, 525 + notch + depth, 0],
			[at, 525 + notch, 0],
			[at, 525 - notch, 0],
			[bottom, 525 - notch - (bottom - at), 0],
			[bottom, 0, cut],
		]
	}

	function B(): Letter {
		const [l, r] = edges("B")
		const top = r - 50
		const [low, high] = bar(525)
		return {
			parts: [[[l, 0], [l, TOP], ...waist(top, r, 80, turn)]],
			holes: [
				[
					[l + v, high],
					[l + v, TOP - h],
					[top - v, TOP - h, inner(turn)],
					[top - v, high, along(80 + notch)],
				],
				[
					[l + v, h],
					[l + v, low],
					[r - v, low, along(130 + notch)],
					[r - v, h, inner(turn)],
				],
			],
		}
	}

	function C(): Letter {
		const [l, r] = edges("C")
		return {
			parts: [
				[
					[r, 0],
					[l, 0, round],
					[l, TOP, round],
					[r, TOP],
					[r, TOP - h],
					[l + v, TOP - h, inside(round)],
					[l + v, h, inside(round)],
					[r, h],
				],
			],
		}
	}

	function D(): Letter {
		const [l, r] = edges("D")
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[r, TOP, round],
					[r, 0, round],
				],
			],
			holes: [
				[
					[l + v, h],
					[l + v, TOP - h],
					[r - v, TOP - h, inside(round)],
					[r - v, h, inside(round)],
				],
			],
		}
	}

	function E(): Letter {
		const [l, r] = edges("E")
		const [low, high] = bar(520)
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[r, TOP],
					[r, TOP - h],
					[l + v, TOP - h],
					[l + v, high],
					[r - 40, high],
					[r - 40, low],
					[l + v, low],
					[l + v, h],
					[r, h],
					[r, 0],
				],
			],
		}
	}

	function F(): Letter {
		const [l, r] = edges("F")
		const [low, high] = bar(507)
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[r, TOP],
					[r, TOP - h],
					[l + v, TOP - h],
					[l + v, high],
					[r - 40, high],
					[r - 40, low],
					[l + v, low],
					[l + v, 0],
				],
			],
		}
	}

	/** In black the bar fills the corner under it. */
	function G(): Letter {
		const [l, r] = edges("G")
		const [low, high] = [600 - h, 600]
		const start = light ? 490 : 510
		return {
			parts: [
				[
					[r - 20, TOP],
					[l, TOP, round],
					[l, 0, round],
					[r, 0],
					[r, high],
					[start, high],
					[start, low, 0],
					[r - v, low, 0],
					[r - v, h],
					[l + v, h, inside(round)],
					[l + v, TOP - h, inside(round)],
					[r - 20, TOP - h],
				],
			],
		}
	}

	function H(): Letter {
		const [l, r] = edges("H")
		const [low, high] = bar(520)
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[l + v, TOP],
					[l + v, high],
					[r - v, high],
					[r - v, TOP],
					[r, TOP],
					[r, 0],
					[r - v, 0],
					[r - v, low],
					[l + v, low],
					[l + v, 0],
				],
			],
		}
	}

	function I(): Letter {
		const [l, r] = edges("I")
		const [from, to] = [500 - v / 2, 500 + v / 2]
		return {
			parts: [
				[
					[l, 0],
					[l, h],
					[from, h],
					[from, TOP - h],
					[l, TOP - h],
					[l, TOP],
					[r, TOP],
					[r, TOP - h],
					[to, TOP - h],
					[to, h],
					[r, h],
					[r, 0],
				],
			],
		}
	}

	function J(): Letter {
		const [l, r] = edges("J")
		return {
			parts: [
				[
					[l, TOP],
					[r, TOP],
					[r, 0, round],
					[l, 0],
					[l, h],
					[r - v, h, inside(round)],
					[r - v, TOP - h],
					[l, TOP - h],
				],
			],
		}
	}

	/** `k`, with more cut off the tips so that it has a crossbar too. */
	function K(): Letter {
		const [l, r] = edges("K")
		const [low, high] = bar(520)
		const trim = light ? 0 : 140
		const tip = r + trim - across
		const from = tip - (TOP - high)
		const to = r + trim - 520
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[l + v, TOP],
					[l + v, high],
					[from, high, 0],
					[
						[from, high],
						[tip, TOP],
					],
					[r, TOP, 0],
					[r, TOP - trim, 0],
					[to, 520, 0],
					[to, 520, 0],
					[r, trim, 0],
					[r, 0, 0],
					[
						[tip, 0],
						[from, low],
					],
					[from, low, 0],
					[l + v, low],
					[l + v, 0],
				],
			],
		}
	}

	function L(): Letter {
		const [l, r] = edges("L")
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[l + v, TOP],
					[l + v, h],
					[r, h],
					[r, 0],
				],
			],
		}
	}

	/** The diagonal goes from a short bar at the top to one at the bottom. */
	function N(): Letter {
		const [l, r] = edges("N")
		// black's diagonal, 160 across for 370 down
		const slope = 160 / 370
		const wide = Math.round(v * Math.hypot(1, slope) * (light ? 1 : 0.85))
		const run = slope * TOP
		const from = Math.round(500 - run / 2 + wide / 2)
		const x = (y: number) => Math.round(from + (TOP - y) * slope)
		// a counter ends where it gets narrow, as in black, or at the bar
		const end = Math.round(Math.max(h, TOP - (r - v - 44 - from) / slope))
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[from, TOP],
					[x(end), end],
					[r - v, end],
					[r - v, TOP],
					[r, TOP],
					[r, 0],
					[1000 - from, 0],
					[1000 - x(end), TOP - end],
					[l + v, TOP - end],
					[l + v, 0],
				],
			],
		}
	}

	function ring(letter: "O" | "0"): Letter {
		const [l, r] = edges(letter)
		const cut = inside(round)
		return {
			parts: [
				[
					[l, 0, round],
					[l, TOP, round],
					[r, TOP, round],
					[r, 0, round],
				],
			],
			holes: [
				[
					[l + v, h, cut],
					[l + v, TOP - h, cut],
					[r - v, TOP - h, cut],
					[r - v, h, cut],
				],
			],
		}
	}

	/** The dot in the middle opens up like that of `i`. */
	function zero(): Letter {
		const { parts, holes = [] } = ring("0")
		const size = light ? ([176, 300] as const) : ([190, 304] as const)
		const { part, hole } = dot(500, 520 - size[1] / 2, size)
		return { parts: [...parts, part], holes: [...holes, hole] }
	}

	function P(): Letter {
		const [l, r] = edges("P")
		const [low, high] = bar(450)
		const cut = fit(inside(bowl), TOP - h - high)
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[r, TOP, bowl],
					[r, low, bowl],
					[l + v, low],
					[l + v, 0],
				],
			],
			holes: [
				[
					[l + v, high],
					[l + v, TOP - h],
					[r - v, TOP - h, cut],
					[r - v, high, cut],
				],
			],
		}
	}

	/** The tail leaves the corner of `O` at a right angle, then goes down. */
	function Q(): Letter {
		const [l, r] = edges("Q")
		const { holes = [] } = ring("O")
		const end = r + 10
		const x = Math.round(r - 0.4 * round)
		const y = x - (r - round)
		const foot = y - across / 2
		return {
			parts: [
				[
					[l, 0, round],
					[l, TOP, round],
					[r, TOP, round],
					[r, round, 0],
					[x, y, 0],
					[x, y, 0],
					[end, y - (end - x), 0],
					[end, -200],
					[end - v, -200, 0],
					[end - v, y - (end - x) - bend, 0],
					[foot + r - round, foot, 0],
					[r - round, 0, 0],
				],
			],
			holes,
		}
	}

	function R(): Letter {
		const [l, r] = edges("R")
		const top = r - 30
		const at = top - 110
		const [low, high] = bar(430)
		const reach = r - at
		// the bowl and the leg meet the bar in one point at 100, and under it in black
		const [arrive, leave] = light ? [430, 430] : [410, 380]
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[top, TOP, bowl],
					[top, arrive + 110, 0],
					[at, arrive, 0],
					[at, leave, 0],
					[r, leave - reach, 0],
					[r, 0],
					[r - v, 0],
					[r - v, leave - reach - bend, 0],
					[at + leave - across - low, low, 0],
					[l + v, low],
					[l + v, 0],
				],
			],
			holes: [
				[
					[l + v, high],
					[l + v, TOP - h],
					[top - v, TOP - h, inner(bowl)],
					[top - v, high, along(110 + arrive - 430)],
				],
			],
		}
	}

	function S(): Letter {
		const [l, r] = edges("S")
		const [low, high] = bar(520)
		const small = bowl - 30
		return {
			parts: [
				[
					[r - 30, TOP],
					[l, TOP, bowl],
					[l, low, small],
					[r - v, low, inner(small)],
					[r - v, h, inner(bowl)],
					[l + 20, h],
					[l + 20, 0],
					[r, 0, bowl],
					[r, high, small],
					[l + v, high, inner(small)],
					[l + v, TOP - h, inner(bowl)],
					[r - 30, TOP - h],
				],
			],
		}
	}

	function T(): Letter {
		const [l, r] = edges("T")
		const [from, to] = [500 - v / 2, 500 + v / 2]
		return {
			parts: [
				[
					[l, TOP],
					[r, TOP],
					[r, TOP - h],
					[to, TOP - h],
					[to, 0],
					[from, 0],
					[from, TOP - h],
					[l, TOP - h],
				],
			],
		}
	}

	/** Its corners are cut much less than those of `O`. */
	function U(): Letter {
		const [l, r] = edges("U")
		const cut = Math.max(0, inside(90))
		return {
			parts: [
				[
					[l, TOP],
					[l, 0, 90],
					[r, 0, 90],
					[r, TOP],
					[r - v, TOP],
					[r - v, h, cut],
					[l + v, h, cut],
					[l + v, TOP],
				],
			],
		}
	}

	/** Its arms end upright where 45 degrees would leave the cell. */
	function X(): Letter {
		const reach = 500 - edges("X")[0]
		const half = across / 2
		const wide = reach - v
		/** A quarter, from the center to its arm and back. */
		const quarter = (sx: 1 | -1, sy: 1 | -1): Vertex[] => {
			const at = (x: number, y: number) => [500 + sx * x, 520 + sy * y] as const
			return [
				[...at(half, 0), 0],
				[...at(reach, reach - half), 0],
				at(reach, 520),
				[...at(wide, 520), 0],
				[...at(wide, wide + half), 0],
				[...at(0, half), 0],
			]
		}
		const [center, side, ...rest] = quarter(-1, -1)
		return {
			parts: [
				[
					rest[0]!,
					side!,
					center!,
					...quarter(-1, 1),
					...quarter(1, 1).reverse(),
					...quarter(1, -1),
					...rest.slice(1).reverse(),
				],
			],
		}
	}

	/** Its arms are upright, then turn to the stem. */
	function Y(): Letter {
		const [l, r] = edges("Y")
		const [from, to] = [500 - v / 2, 500 + v / 2]
		const turnAt = light ? 840 : 775
		const join = turnAt - (from - l)
		const middle = l + turnAt + across - 500
		return {
			parts: [
				[
					[l, TOP],
					[l, turnAt, 0],
					[from, join, 0],
					[from, 0],
					[to, 0],
					[to, join, 0],
					[r, turnAt, 0],
					[r, TOP],
					[r - v, TOP],
					[r - v, turnAt + bend, 0],
					[500, middle, 0],
					[500, middle, 0],
					[l + v, turnAt + bend, 0],
					[l + v, TOP],
				],
			],
		}
	}

	/** The diagonal goes from a short stem on the right to one on the left. */
	function Z(): Letter {
		const [l, r] = edges("Z")
		const below = 20 - across / 2
		const above = 20 + across / 2
		// where the insides of the diagonal end, at a stem or at a bar
		const x = Math.min(r - v, TOP - h - above)
		const half: Light[] = [
			[l, TOP],
			[r, TOP],
			[r, r + below, 0],
			[1000 - x, 1000 - x + below, 0],
			[
				[1000 - x, h],
				[1000 - x, h],
			],
		]
		return {
			parts: [
				[
					...half,
					[r, h],
					[r, 0],
					[l, 0],
					[l, l + above, 0],
					[x, x + above, 0],
					[
						[x, TOP - h],
						[x, TOP - h],
					],
					[l, TOP - h],
				],
			],
		}
	}

	/** Black's flag has a flat underside, which shrinks to nothing. */
	function one(): Letter {
		const [l, r] = edges("1")
		const [from, to] = [535 - v / 2, 535 + v / 2]
		const flag = from - (light ? 270 : 240)
		const under = TOP - (from - flag) - across
		return {
			parts: [
				[
					[l, 0],
					[l, h],
					[from, h],
					[
						[from, TOP - across],
						[from, TOP - across],
					],
					[flag, under, 0],
					[
						[flag, under],
						[flag, under],
					],
					[flag, TOP - (from - flag), 0],
					[from, TOP, 0],
					[to, TOP],
					[to, h],
					[r, h],
					[r, 0],
				],
			],
		}
	}

	/** Like `z`, with a diagonal on both sides of a bar. */
	function two(): Letter {
		const [l, r] = edges("2")
		const [low, high] = bar(520)
		const [first, second] = light ? [240, 180] : [240, 190]
		const tick = light ? 300 : 370
		return {
			parts: [
				[
					[l, TOP],
					[r, TOP, bowl],
					[r, low + first, 0],
					[r - first, low, 0],
					[l + v, low, inner(second)],
					[l + v, h],
					[r - v, h],
					[r - v, tick],
					[r, tick],
					[r, 0],
					[l, 0],
					[l, high - second, 0],
					[l + second, high, 0],
					[r - v, high, Math.min(inner(first), gap - inner(bowl))],
					[r - v, TOP - h, inner(bowl)],
					[l, TOP - h],
				],
			],
		}
	}

	function three(): Letter {
		const [l, r] = edges("3")
		const top = r - 50
		const [low, high] = bar(525)
		const start = light ? 340 : 300
		return {
			parts: [
				[
					[l + 10, TOP],
					...waist(top, r, 80, bowl - 20),
					[l, 0],
					[l, h],
					[r - v, h, inner(bowl - 20)],
					[r - v, low, along(130 + notch)],
					[start, low],
					[start, high],
					[top - v, high, along(80 + notch)],
					[top - v, TOP - h, inner(bowl - 20)],
					[l + 10, TOP - h],
				],
			],
		}
	}

	/** The diagonal goes from a short stem on the left to a flat top. */
	function four(): Letter {
		const [l, r] = edges("4")
		const [low, high] = bar(light ? 325 : 340)
		const right = light ? 810 : 850
		const start = light ? 520 : 570
		const x = Math.min(right - v, l - start + TOP - h + across)
		return {
			parts: [
				[
					[right - v, 0],
					[right - v, low],
					[l, low],
					[l, start, 0],
					[l + TOP - start, TOP, 0],
					[right, TOP],
					[right, high],
					[r, high],
					[r, low],
					[right, low],
					[right, 0],
				],
			],
			holes: [
				[
					[l + v, high],
					[l + v, start - bend, 0],
					[x, x - l + start - across, 0],
					[right - v, x - l + start - across],
					[right - v, high],
				],
			],
		}
	}

	function five(): Letter {
		const [l, r] = edges("5")
		const [low, high] = bar(520)
		return {
			parts: [
				[
					[l, TOP],
					[r - 40, TOP],
					[r - 40, TOP - h],
					[l + v, TOP - h],
					[l + v, high],
					[r, high, bowl],
					[r, 0, bowl],
					[l - 20, 0],
					[l - 20, h],
					[r - v, h, inner(bowl)],
					[r - v, low, inner(bowl)],
					[l, low],
				],
			],
		}
	}

	function six(): Letter {
		const [l, r] = edges("6")
		const [low, high] = bar(520)
		return {
			parts: [
				[
					[r - 50, TOP],
					[l, TOP, round],
					[l, 0, bowl],
					[r, 0, bowl],
					[r, high, bowl],
					[l + v, high],
					[l + v, TOP - h, inner(round)],
					[r - 50, TOP - h],
				],
			],
			holes: [
				[
					[l + v, h, inner(bowl)],
					[l + v, low],
					[r - v, low, inner(bowl)],
					[r - v, h, inner(bowl)],
				],
			],
		}
	}

	function seven(): Letter {
		const [l, r] = edges("7")
		const to = 495 + v / 2
		const start = light ? 740 : 690
		const join = start - (r - to)
		const tick = light ? 720 : 640
		return {
			parts: [
				[
					[l, TOP],
					[r, TOP],
					[r, start, 0],
					[to, join, 0],
					[to, 0],
					[to - v, 0],
					[to - v, join + bend, 0],
					[r - v, start + bend, 0],
					[r - v, TOP - h],
					[l + v, TOP - h],
					[l + v, tick],
					[l, tick],
				],
			],
		}
	}

	function eight(): Letter {
		const [l, r] = edges("8")
		const [low, high] = bar(525)
		const cut = bowl - 20
		const right = waist(r - 40, r, 80, cut)
		const left = right.map(([x, y, ...rest]): Vertex => {
			return [1000 - (x as number), y as number, ...rest] as unknown as Vertex
		})
		const [a, b] = [l + 40 + v, r - 40 - v]
		return {
			parts: [[left[0]!, ...right, ...left.slice(1).reverse()]],
			holes: [
				[
					[a, high, along(80 + notch)],
					[a, TOP - h, inner(cut)],
					[b, TOP - h, inner(cut)],
					[b, high, along(80 + notch)],
				],
				[
					[l + v, h, inner(cut)],
					[l + v, low, along(120 + notch)],
					[r - v, low, along(120 + notch)],
					[r - v, h, inner(cut)],
				],
			],
		}
	}

	function nine(): Letter {
		const [l, r] = edges("9")
		const [low, high] = bar(520)
		return {
			parts: [
				[
					[l + 50, 0],
					[r, 0, round],
					[r, TOP, bowl],
					[l, TOP, bowl],
					[l, low, bowl],
					[r - v, low],
					[r - v, h, inner(round)],
					[l + 50, h],
				],
			],
			holes: [
				[
					[r - v, TOP - h, inner(bowl)],
					[r - v, high],
					[l + v, high, inner(bowl)],
					[l + v, TOP - h, inner(bowl)],
				],
			],
		}
	}

	return {
		A: A(),
		B: B(),
		C: C(),
		D: D(),
		E: E(),
		F: F(),
		G: G(),
		H: H(),
		I: I(),
		J: J(),
		K: K(),
		L: L(),
		M: pen.m("M", TOP, 240),
		N: N(),
		O: ring("O"),
		P: P(),
		Q: Q(),
		R: R(),
		S: S(),
		T: T(),
		U: U(),
		V: pen.v("V", TOP),
		W: pen.w("W", TOP),
		X: X(),
		Y: Y(),
		Z: Z(),
		0: zero(),
		1: one(),
		2: two(),
		3: three(),
		4: four(),
		5: five(),
		6: six(),
		7: seven(),
		8: eight(),
		9: nine(),
	}
}
