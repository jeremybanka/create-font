/**
 * Sketches of two lighter masters for Ferox, 100 and 650, that match the black
 * letters corner for corner.
 *
 * Black gives some strokes extra weight: the horizontals of `c` and `v`, the
 * stems of `i`, `l`, `t` and `f`. At 650 every letter has the same two widths,
 * and from there to 100 it only gets thinner. The skeletons are black's own at
 * every weight, so nothing turns into a more usual letter on the way.
 *
 * Every vertex here belongs to the vertex at the same place in the black letter.
 * Where black has a nip, these have two points that can open into a whole
 * diagonal, so the weights interpolate and a slot unfolds into a counter. An edge
 * may grow from nothing or shrink to nothing, but it never turns.
 *
 *     node prototypes/heavy-mono/masters.ts > masters.json
 */
import { capitals, FOLDS as MORE, sides } from "./masters-capitals.ts"
import { glyphs } from "./ferox/glyphs.ts"
import { apart, pinhole } from "./ferox/lighten.ts"
import { drawn } from "./ferox/shapes.ts"
import { corner, cuts, type Point, type Vertex } from "./geometry.ts"

/** A corner with its cut, or both points of the corner. */
export type Light = Vertex | readonly [Point, Point]
export type Letter = Readonly<{
	parts: readonly (readonly Light[])[]
	holes?: readonly (readonly Light[])[]
}>

export interface Weight {
	/** Widths of vertical and horizontal strokes. */
	readonly stem: number
	readonly bar: number
	/** Both for `m` and `w`, which have a stroke more than the others. */
	readonly dense: number
	readonly nip: number
	/** Cuts of round corners, of heels like that of `l`, of turns, and of joins with a stem. */
	readonly round: number
	readonly heel: number
	readonly turn: number
	readonly join: number
	/** The long diagonals of `v` and `w`, and the divot of `m`. */
	readonly slant: number
	readonly wedge: number
	readonly divot: number
	/** How much of the tip of a diagonal stroke is cut off. */
	readonly trim: number
	/** The bottom of the bowl of `g`, and the depth of its waist. */
	readonly bowl: number
	readonly step: number
	/** How far the diagonals of `z` go down before they meet its crossbar. */
	readonly drop: number
	/** Width and height of the dots of `i` and `j`, and of the period. */
	readonly tittle: readonly [number, number]
	readonly period: readonly [number, number]
	/** Dots keep their size as they get lighter, and open up from here down. */
	readonly hollow: boolean
	/** Left and right sidebearings. */
	readonly sides: Readonly<Record<string, readonly [number, number]>>
}

export const WEIGHTS: Readonly<Record<100 | 650, Weight>> = {
	100: {
		stem: 32,
		bar: 32,
		dense: 32,
		nip: 0,
		round: 260,
		heel: 220,
		turn: 160,
		join: 160,
		slant: 340,
		wedge: 230,
		divot: 120,
		trim: 0,
		bowl: 130,
		step: 86,
		drop: 190,
		tittle: [272, 220],
		period: [292, 276],
		hollow: true,
		sides: {
			a: [100, 150],
			b: [150, 122],
			c: [105, 95],
			d: [122, 150],
			e: [100, 90],
			f: [92, 88],
			g: [120, 108],
			h: [150, 150],
			i: [85, 90],
			j: [100, 185],
			k: [150, 60],
			l: [42, 50],
			m: [105, 105],
			n: [150, 150],
			o: [90, 90],
			p: [150, 122],
			q: [122, 150],
			r: [90, 80],
			s: [108, 102],
			t: [92, 92],
			u: [150, 150],
			v: [135, 98],
			w: [98, 78],
			x: [46, 46],
			y: [135, 120],
			z: [85, 85],
		},
	},
	650: {
		stem: 200,
		bar: 172,
		dense: 160,
		nip: 20,
		round: 300,
		heel: 240,
		turn: 160,
		join: 125,
		slant: 330,
		wedge: 230,
		divot: 105,
		trim: 90,
		bowl: 84,
		step: 86,
		drop: 150,
		tittle: [296, 232],
		period: [320, 300],
		hollow: false,
		sides: {
			a: [84, 116],
			b: [120, 102],
			c: [76, 84],
			d: [102, 120],
			e: [78, 74],
			f: [66, 66],
			g: [90, 86],
			h: [120, 120],
			i: [62, 68],
			j: [96, 110],
			k: [120, 48],
			l: [34, 42],
			m: [88, 88],
			n: [120, 120],
			o: [66, 66],
			p: [120, 102],
			q: [102, 120],
			r: [64, 58],
			s: [86, 82],
			t: [64, 70],
			u: [120, 120],
			v: [106, 66],
			w: [82, 62],
			x: [38, 38],
			y: [100, 90],
			z: [82, 82],
		},
	},
}

/**
 * Strokes look even, not measure even: a letter with little ink gets strokes 4%
 * heavier, and one with a lot 5% lighter, so that a block of text has one grey.
 */
const HEFT = { sparse: 1.04, dense: 0.95 }
const SPARSE = "cfilrtvCFIJLTVY17"
const DENSE = "abdegpqsyzABEGNQRS02345689"
function weigh(weight: Weight, letter: string): Weight {
	const heft = SPARSE.includes(letter)
		? HEFT.sparse
		: DENSE.includes(letter)
			? HEFT.dense
			: 1
	const even = (stroke: number) => 2 * Math.round((stroke * heft) / 2)
	return { ...weight, stem: even(weight.stem), bar: even(weight.bar) }
}

const X = 864
const TOP = 1152
const EAR = 1040
const FOOT = -280
const MIDDLE = X / 2
/** The bottom of the dots of `i` and `j`. */
const DOT = 968
const BLACK_NIP = 30

export function draw(weight: Weight): Record<string, Letter> {
	const { stem: v, bar: h, round, heel, turn, join, trim } = weight
	/** What a diagonal stroke covers of a horizontal or vertical line. */
	const cover = (stem: number, bar: number) =>
		Math.round(((stem + bar) / 2) * Math.SQRT2)
	const across = cover(v, h)
	/** The cut inside a corner whose outside has this cut. */
	const inside = (cut: number) => cut + across - v - h
	/** A cut inside a counter leaves some of the shortest side there. */
	const fit = (cut: number, room: number) =>
		Math.max(0, Math.min(cut, Math.round(room * 0.75)))
	/** The cut under a stroke that leaves a stem on a diagonal. */
	const under = join + across - h
	/** The bar in the middle, on the center of black's. */
	const [low, high] = [MIDDLE - h / 2, MIDDLE + h / 2]
	/** The height of a counter between two of three bars. */
	const gap = low - h
	/** The outer edges of a letter. */
	const edges = (letter: string) => {
		const [left, right] = (weight.sides[letter] ?? sides(weight)[letter])!
		return [left, 1000 - right] as const
	}
	const mirror = (outline: readonly Light[]): Light[] =>
		outline.map((at): Light =>
			typeof at[0] === "number"
				? ([1000 - at[0], ...at.slice(1)] as unknown as Vertex)
				: ((at as readonly [Point, Point]).map(([x, y]) => [
						1000 - x,
						y,
					]) as unknown as [Point, Point]),
		)

	/** `h` and `n`. */
	function arch(letter: string, top: number): Letter {
		const [l, r] = edges(letter)
		return {
			parts: [
				[
					[l, 0],
					[l, top],
					[l + v, top],
					[l + v, X - join, 0],
					[l + v, X - join, 0],
					[l + v + join, X, 0],
					[r, X],
					[r, 0],
					[r - v, 0],
					[r - v, X - h],
					[l + v, X - h, under],
					[l + v, 0],
				],
			],
		}
	}

	function a(): Letter {
		const [l, r] = edges("a")
		return {
			parts: [
				[
					[r, 0],
					[r - v, 0],
					[r - v, join, 0],
					[r - v, join, 0],
					[r - v - join, 0, 0],
					[l, 0],
					[l, high, turn],
					[r - v, high],
					[r - v, X - h],
					[l + 25, X - h],
					[l + 25, X],
					[r, X],
				],
			],
			holes: [
				[
					[l + v, h],
					[l + v, low, inside(turn)],
					[r - v, low],
					[r - v, h, fit(under, gap)],
				],
			],
		}
	}

	function b(): Letter {
		const [l, r] = edges("b")
		return {
			parts: [
				[
					[l, 0],
					[l, TOP],
					[l + v, TOP],
					[l + v, X - join, 0],
					[l + v, X - join, 0],
					[l + v + join, X, 0],
					[r, X],
					[r, 0],
				],
			],
			holes: [
				[
					[l + v, h],
					[l + v, X - h, under],
					[r - v, X - h],
					[r - v, h],
				],
			],
		}
	}

	function c(): Letter {
		const [l, r] = edges("c")
		return {
			parts: [
				[
					[r, 0],
					[l, 0, round],
					[l, X, round],
					[r, X],
					[r, X - h],
					[l + v, X - h, inside(round)],
					[l + v, h, inside(round)],
					[r, h],
				],
			],
		}
	}

	function d(): Letter {
		const [l, r] = edges("d")
		return {
			parts: [
				[
					[r, 0],
					[r, TOP],
					[r - v, TOP],
					[r - v, X - join, 0],
					[r - v, X - join, 0],
					[r - v - join, X, 0],
					[l, X],
					[l, 0],
				],
			],
			holes: [
				[
					[l + v, h],
					[l + v, X - h],
					[r - v, X - h, under],
					[r - v, h],
				],
			],
		}
	}

	function e(): Letter {
		const [l, r] = edges("e")
		return {
			parts: [
				[
					[l, X],
					[r, X],
					[r, low, turn],
					[l + v, low],
					[l + v, h, fit(inside(heel), gap)],
					[r - 30, h],
					[r - 30, 0],
					[l, 0, heel],
				],
			],
			holes: [
				[
					[l + v, high],
					[l + v, X - h],
					[r - v, X - h],
					[r - v, high, inside(turn)],
				],
			],
		}
	}

	/** The hook is one diagonal from the crossbar to the top. */
	function f(): Letter {
		const [l, r] = edges("f")
		const s = 440 - Math.round(v / 2)
		return {
			parts: [
				[
					[s, 0],
					[s, X - h],
					[l, X - h],
					[l, X],
					[s, X, 0],
					[s + TOP - X, TOP, 0],
					[r, TOP],
					[r, TOP - h],
					[
						[s + TOP - X - h + across, TOP - h],
						[s + across, X],
					],
					[s + across, X, 0],
					[r - 40, X],
					[r - 40, X - h],
					[s + v, X - h],
					[s + v, 0],
				],
			],
		}
	}

	const { bowl, step, drop } = weight
	const bend = across - v
	/** The right side of `g` from its bowl down to the foot, and the left up. */
	const [end, elbow] = [98, 98 - step]
	const link = (l: number, r: number): readonly Light[] => [
		[l + step + v, bowl, 0],
		[
			[l + step + v, end - bend],
			[l + v, elbow - bend],
		],
		[l + v, FOOT + h],
		[r, FOOT + h],
		[r, FOOT],
		[l, FOOT],
		[l, elbow, 0],
		[l + step, end, 0],
		[l + step, bowl + h / 2, 0],
		[l, bowl + h / 2 + step, 0],
	]
	/** The inside of the corner where the bowl runs into the link. */
	const chin = step + across - v - h / 2

	/** Black's ear is a wedge that shrinks into the right stem, which goes on up. */
	function g(): Letter {
		const [l, r] = edges("g")
		return {
			parts: [
				[
					[l, X],
					[r - v, X, 0],
					[r - v, X, 0],
					[r - v, EAR, 0],
					[r, EAR],
					[r, bowl, turn],
					...link(l, r),
				],
			],
			holes: [
				[
					[l + v, bowl + h, chin],
					[l + v, X - h],
					[r - v, X - h],
					[r - v, bowl + h, inside(turn)],
				],
			],
		}
	}

	function hook(letter: "i" | "l", top: number): Letter {
		const [l, r] = edges(letter)
		const [from, to] = [500 - v / 2, 500 + v / 2]
		return {
			parts: [
				[
					[l, top],
					[to, top],
					[to, h, inside(heel)],
					[r, h],
					[r, 0],
					[from, 0, heel],
					[from, top - h],
					[l, top - h],
				],
			],
		}
	}
	/** A solid dot has a hole two units wide, which the lighter weight opens. */
	function dot(
		center: number,
		bottom: number,
		[width, height]: readonly [number, number],
	) {
		const box = (x: number, y: number): Vertex[] => [
			[center - x, bottom + height / 2 - y],
			[center - x, bottom + height / 2 + y],
			[center + x, bottom + height / 2 + y],
			[center + x, bottom + height / 2 - y],
		]
		return {
			part: box(width / 2, height / 2),
			hole: weight.hollow ? box(width / 2 - v, height / 2 - h) : box(1, 1),
		}
	}
	/** The dot is flush with the right side of the stem. */
	const dotted = (letter: Letter, right: number): Letter => {
		const center = right - weight.tittle[0] / 2
		const { part, hole } = dot(center, DOT, weight.tittle)
		return { parts: [...letter.parts, part], holes: [hole] }
	}
	function period(): Letter {
		const { part, hole } = dot(500, 0, weight.period)
		return { parts: [part], holes: [hole] }
	}

	/** Its waist and foot are those of `g`, and the foot goes out past the stem. */
	function j(): Letter {
		const [l, r] = edges("j")
		const out = 66
		const [from, to] = [r - out - v, r - out]
		const top = 220
		// as low as black's, or as the bar of the foot lets the inside go
		const bottom = Math.max(100, FOOT + h + 25 + bend + step + out)
		const heel = bottom - step - out
		return dotted(
			{
				parts: [
					[
						[l, X],
						[to, X],
						[to, top, 0],
						[to - step, top - step, 0],
						[to - step, bottom, 0],
						[r, heel, 0],
						[r, FOOT],
						[l, FOOT],
						[l, FOOT + h],
						[r - v, FOOT + h],
						[r - v, heel - bend, 0],
						[from - step, bottom - bend, 0],
						[from - step, top - step + bend, 0],
						[from, top + bend, 0],
						[from, X - h],
						[l, X - h],
					],
				],
			},
			to,
		)
	}

	/** Two diagonals that start at the end of the crossbar. */
	function k(): Letter {
		const [l, r] = edges("k")
		const tip = r + trim - across
		const from = tip - (X - high)
		const to = r + trim - MIDDLE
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
						[tip, X],
					],
					[r, X, 0],
					[r, X - trim, 0],
					[to, MIDDLE, 0],
					[to, MIDDLE, 0],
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

	function m(letter = "m", top = X, leg = 160): Letter {
		const [l, r] = edges(letter)
		const { dense: v } = weight
		// black's is 100 deep in `m` and 160 in `M`
		const divot = weight.divot + (top === X ? 0 : 45)
		const [from, to] = [500 - v / 2, 500 + v / 2]
		const under = divot + cover(v, v) - 1.5 * v
		return {
			parts: [
				[
					[l, 0],
					[l, top],
					[500 - divot, top, 0],
					[500, top - divot, 0],
					[500, top - divot, 0],
					[500 + divot, top, 0],
					[r, top],
					[r, 0],
					[r - v, 0],
					[r - v, top - v],
					[to, top - v, under],
					[to, leg],
					[from, leg],
					[from, top - v, under],
					[l + v, top - v],
					[l + v, 0],
				],
			],
		}
	}

	function o(): Letter {
		const [l, r] = edges("o")
		const cut = inside(round)
		return {
			parts: [
				[
					[l, 0, round],
					[l, X, round],
					[r, X, round],
					[r, 0, round],
				],
			],
			holes: [
				[
					[l + v, h, cut],
					[l + v, X - h, cut],
					[r - v, X - h, cut],
					[r - v, h, cut],
				],
			],
		}
	}

	function p(letter: "p" | "q"): Letter {
		const [left, right] = weight.sides[letter]!
		const [l, r] = letter === "p" ? [left, 1000 - right] : [right, 1000 - left]
		const outline: Light[] = [
			[l, X],
			[l, FOOT],
			[l + v, FOOT],
			[l + v, join, 0],
			[l + v, join, 0],
			[l + v + join, 0, 0],
			[r, 0],
			[r, X],
		]
		if (letter === "p") {
			return {
				parts: [outline],
				holes: [
					[
						[l + v, h, under],
						[l + v, X - h],
						[r - v, X - h],
						[r - v, h],
					],
				],
			}
		}
		return {
			parts: [mirror(outline)],
			holes: [
				mirror([
					[r - v, h],
					[r - v, X - h],
					[l + v, X - h],
					[l + v, h, under],
				]),
			],
		}
	}

	function r(): Letter {
		const [l, right] = edges("r")
		const s = 420 - v / 2
		return {
			parts: [
				[
					[s, 0],
					[s, X - h],
					[l, X - h],
					[l, X],
					[s + v, X],
					[s + v, X - join, 0],
					[s + v, X - join, 0],
					[s + v + join, X, 0],
					[right, X],
					[right, X - h],
					[s + v, X - h, under],
					[s + v, 0],
				],
			],
		}
	}

	function s(): Letter {
		const [l, r] = edges("s")
		return {
			parts: [
				[
					[l + 20, 0],
					[r, 0],
					[r, high, turn],
					[l + v, high, inside(turn)],
					[l + v, X - h],
					[r - 20, X - h],
					[r - 20, X],
					[l, X],
					[l, low, turn],
					[r - v, low, inside(turn)],
					[r - v, h],
					[l + 20, h],
				],
			],
		}
	}

	function t(): Letter {
		const [l, r] = edges("t")
		const s = 430 - v / 2
		return {
			parts: [
				[
					[s, X - h],
					[l, X - h],
					[l, X],
					[s, X],
					[s, EAR],
					[s + v, EAR],
					[s + v, X],
					[r, X],
					[r, X - h],
					[s + v, X - h],
					[s + v, h, inside(heel)],
					[r, h],
					[r, 0],
					[s, 0, heel],
				],
			],
		}
	}

	function u(): Letter {
		const [l, r] = edges("u")
		return {
			parts: [
				[
					[r, X],
					[r, 0],
					[r - v, 0],
					[r - v, join, 0],
					[r - v, join, 0],
					[r - v - join, 0, 0],
					[l, 0],
					[l, X],
					[l + v, X],
					[l + v, h],
					[r - v, h, under],
					[r - v, X],
				],
			],
		}
	}

	/** The long diagonal tells it from `u`. */
	function vee(letter = "v", top = X): Letter {
		const [l, r] = edges(letter)
		const slant = weight.slant + (top === X ? 0 : 110)
		return {
			parts: [
				[
					[l, 0],
					[l, top],
					[l + v, top],
					[l + v, h],
					[r - v, h, inside(slant)],
					[r - v, top],
					[r, top],
					[r, 0, slant],
				],
			],
		}
	}

	function w(letter = "w", top = X): Letter {
		const [l, r] = edges(letter)
		const { dense: v, wedge } = weight
		const middle = Math.round((l + r) / 2)
		return {
			parts: [
				[
					[l, 0],
					[l, top],
					[l + v, top],
					[l + v, v],
					[middle - v / 2, v],
					[middle - v / 2, top],
					[middle + v / 2, top],
					[middle + v / 2, v],
					[r - v, v, fit(wedge + cover(v, v) - 2 * v, (r - l - 3 * v) / 2)],
					[r - v, top],
					[r, top],
					[r, 0, wedge],
				],
			],
		}
	}

	/** Two diagonals through the center. */
	function x(): Letter {
		const [l, r] = edges("x")
		const half = across / 2
		const reach = MIDDLE - half
		// the corners at the sides are cut off where they leave the cell's edge
		const cut = Math.max(0, l - (500 - MIDDLE - half))
		return {
			parts: [
				[
					[l, X, 0],
					[500 - reach, X, 0],
					[500, MIDDLE + half, 0],
					[500, MIDDLE + half, 0],
					[500 + reach, X, 0],
					[r, X, 0],
					[r, X - cut, 0],
					[500 + half, MIDDLE, 0],
					[500 + half, MIDDLE, 0],
					[r, cut, 0],
					[r, 0, 0],
					[500 + reach, 0, 0],
					[500, MIDDLE - half, 0],
					[500, MIDDLE - half, 0],
					[500 - reach, 0, 0],
					[l, 0, 0],
					[l, cut, 0],
					[500 - half, MIDDLE, 0],
					[500 - half, MIDDLE, 0],
					[l, X - cut, 0],
				],
			],
		}
	}

	/** The foot of `g`, mirrored, under a cup. */
	function y(): Letter {
		const [l, r] = edges("y")
		const [corner, knee, inner, tip, bottom, heel, ...side] = mirror(
			link(1000 - r, 1000 - l),
		) as [Light, readonly [Point, Point], ...Light[]]
		return {
			parts: [
				[
					[l, X],
					[l + v, X],
					[l + v, bowl + h],
					[r - v, bowl + h, chin],
					[r - v, X],
					[r, X],
					...side.reverse(),
					heel!,
					bottom!,
					tip!,
					inner!,
					[knee[1], knee[0]],
					corner,
					[l, bowl],
				],
			],
		}
	}

	/**
	 * Three bars, like black: a short stem and a short diagonal take the top bar to
	 * the crossbar, which goes on to both sides, and the same turned for the bottom.
	 */
	function z(letter = "z", top = X): Letter {
		const [l, r] = edges(letter)
		const high = (top + h) / 2
		// the inside of the diagonal, from the crossbar to the stem or the top bar
		const from = r - drop - across
		const rise = Math.min(r - v - from, top - h - high)
		const half: Light[] = [
			[l, high],
			[
				[from, high],
				[from + rise, high + rise],
			],
			[from + rise, top - h, 0],
			[l, top - h],
			[l, top],
			[r, top],
			[r, high + drop, 0],
			[r - drop, high, 0],
			[r - drop, high, 0],
			[r, high],
		]
		const turn = ([x, y]: Point): Point => [1000 - x, top - y]
		const turned = half.map((at): Light => {
			if (typeof at[0] !== "number") {
				const [one, two] = at as readonly [Point, Point]
				return [turn(one), turn(two)]
			}
			const [x, y, cut] = at as Vertex
			return cut === undefined ? [1000 - x, top - y] : [1000 - x, top - y, cut]
		})
		return { parts: [[...half, ...turned]] }
	}

	return {
		a: a(),
		b: b(),
		c: c(),
		d: d(),
		e: e(),
		f: f(),
		g: g(),
		h: arch("h", TOP),
		i: dotted(hook("i", X), 500 + v / 2),
		j: j(),
		k: k(),
		l: hook("l", TOP),
		m: m(),
		n: arch("n", X),
		o: o(),
		p: p("p"),
		q: p("q"),
		r: r(),
		s: s(),
		t: t(),
		u: u(),
		v: vee(),
		w: w(),
		x: x(),
		y: y(),
		z: z(),
		".": period(),
		...capitals(weight, { across, inside, fit, v: vee, w, m, z, dot }),
	}
}

/**
 * Points on black's outlines, which don't change them, where a lighter weight has
 * an edge that black doesn't. Each goes in front of the corner with its number.
 */
const FOLDS: Readonly<Record<string, readonly [number, Vertex][]>> = {
	g: [
		[2, [755, 1040, 0]],
		[5, [429, 54, 0]],
	],
	j: [
		[10, [515, 60, 0]],
		[10, [515, 60, 0]],
		[10, [515, 160, 0]],
		[10, [515, 160, 0]],
	],
	y: [[15, [582, 54, 0]]],
}
function unfold(character: string, outline: readonly Vertex[]) {
	const folds = FOLDS[character] ?? MORE[character] ?? []
	return outline.flatMap((vertex, index) => [
		...folds.filter(([at]) => at === index).map(([, point]) => point),
		vertex,
	])
}

/** A hole two units wide in the center of a black dot, as in Theia. */
function closed(dot: readonly Vertex[]): Vertex[] {
	const middle = (axis: 0 | 1) => {
		const all = dot.map((vertex) => vertex[axis])
		return (Math.min(...all) + Math.max(...all)) / 2
	}
	return pinhole([middle(0), middle(1)], dot)
}

/** A black letter in one piece, with the dot of `i` and `j`. */
function heavy(character: string) {
	if (character === ".") {
		const { parts = [] } = drawn(character)
		return { parts, holes: parts.map(closed) }
	}
	if (character !== "i" && character !== "j") {
		const {
			parts = [],
			holes = [],
			...rest
		} = glyphs[character] ?? drawn(character)
		// only the zero has a shape inside its counter
		const islands = ("islands" in rest && rest.islands) || []
		return {
			parts: [
				...parts.map((outline) => unfold(character, outline)),
				...islands,
			],
			holes: [...holes, ...islands.map(closed)],
		}
	}
	const shift = character === "j" ? 195 : 0
	const dot = glyphs["dotaccentcomb"]!.parts![0]!.map(([x, y]): Vertex => [
		x + shift,
		y,
	])
	return {
		parts: [unfold(character, glyphs[`${character}dotless`]!.parts![0]!), dot],
		holes: [closed(dot)],
	}
}

/** The points of a lighter outline, one for each point of the black one. */
export function follow(
	black: readonly Vertex[],
	light: readonly Light[],
	nip: number,
	blackNip = BLACK_NIP,
): Point[] {
	if (black.length !== light.length) {
		throw new Error(`${black.length} corners, but ${light.length} here`)
	}
	// a corner given as two points has its last one next to the corner after it
	const near = (index: number, side: 0 | 1): Point => {
		const at = light.at(index % light.length)!
		return typeof at[0] === "number"
			? [at[0], at[1] as number]
			: (at as readonly [Point, Point])[side]
	}
	return cuts(black, blackNip).flatMap((cut, index): Point[] => {
		if (cut === 0) return [near(index, 0)]
		const at = light[index]!
		if (typeof at[0] !== "number") return [...(at as readonly [Point, Point])]
		const own = [near(index - 1, 1), at as Vertex, near(index + 1, 0)]
		return corner(own, 1, (at as Vertex)[2] ?? nip)
	})
}

/** A letter in another box than its cell: narrower, lower or a little wider. */
export interface Fit {
	readonly height: number
	readonly x: readonly [number, number]
	readonly y: readonly [number, number]
	/** How heavy the strokes of the small letter are, next to those of a large one. */
	readonly heft?: readonly [number, number]
}

/** Every outline of a letter at 100, 650 and 900. */
export function masters(character: string, fit?: Fit) {
	const black = heavy(character)
	const sx = fit === undefined ? 1 : (fit.x[1] - fit.x[0]) / 1000
	const sy = fit === undefined ? 1 : (fit.y[1] - fit.y[0]) / fit.height
	const scale = Math.min(sx, sy, 1)
	const place = <Outline extends readonly Light[]>(outline: Outline) => {
		if (fit === undefined) return outline
		const to = (x: number, y: number) => [
			Math.round(fit.x[0] + x * sx),
			Math.round(fit.y[0] + y * sy),
		]
		return outline.map((at) =>
			typeof at[0] === "number"
				? [
						...to(at[0], at[1] as number),
						...at.slice(2).map((cut) => Math.round((cut as number) * scale)),
					]
				: (at as readonly [Point, Point]).map(([x, y]) => to(x, y)),
		) as unknown as Outline
	}
	const letters = ([100, 650] as const).map((which, index) => {
		const weight = WEIGHTS[which]
		const heft = fit?.heft?.[index]
		// small letters have strokes that are heavier before they shrink
		const own =
			heft === undefined
				? weigh(weight, character)
				: {
						...weight,
						stem: Math.round((weight.stem * heft) / sx),
						bar: Math.round((weight.bar * heft) / sy),
						dense: Math.round((weight.dense * heft) / sx),
					}
		return [weight.nip * scale, draw(own)[character]!] as const
	})
	const every = (kind: "parts" | "holes") =>
		(black[kind] ?? []).map((outline, index) => [
			...letters.map(([nip, letter]) =>
				apart(
					follow(
						place(outline),
						place(letter[kind]![index]!),
						nip,
						BLACK_NIP * scale,
					),
				),
			),
			apart(
				follow(
					place(outline),
					place(outline),
					BLACK_NIP * scale,
					BLACK_NIP * scale,
				),
			),
		])
	return { parts: every("parts"), holes: every("holes") }
}

if (import.meta.main) {
	console.log(
		JSON.stringify(
			Object.fromEntries(
				Object.keys(draw(WEIGHTS[100])).map((character) => [
					character,
					masters(character),
				]),
			),
		),
	)
}
