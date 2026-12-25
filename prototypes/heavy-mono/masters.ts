/**
 * Sketches of two lighter masters for Ferox, 100 and 400, that match the black
 * letters corner for corner.
 *
 * Every vertex here belongs to the vertex at the same place in the black letter.
 * Where black has a nip, these have two points that can open into a whole
 * diagonal, so the weights interpolate and a slot unfolds into a counter.
 *
 *     node prototypes/heavy-mono/masters.ts > masters.json
 */
import { glyphs } from "./ferox/glyphs.ts"
import { drawn } from "./ferox/shapes.ts"
import { corner, cuts, type Point, type Vertex } from "./geometry.ts"

/** A corner with its cut, or both points of the corner. */
type Light = Vertex | readonly [Point, Point]
type Letter = Readonly<{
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
	/** Cuts of round corners, of turns, and of joins with a stem. */
	readonly round: number
	readonly turn: number
	readonly join: number
	/** The long diagonals of `v` and `w`, and the divot of `m`. */
	readonly slant: number
	readonly wedge: number
	readonly divot: number
	/** How much of the tip of a diagonal stroke is cut off. */
	readonly trim: number
	/** The bottom of the bowl of `g`, where its waist ends, and how deep it is. */
	readonly bowl: number
	readonly waist: number
	readonly step: number
	/** Width, height and center of the dots. */
	readonly dot: readonly [number, number, number]
	/** Left and right sidebearings. */
	readonly sides: Readonly<Record<string, readonly [number, number]>>
}

export const WEIGHTS: Readonly<Record<100 | 400, Weight>> = {
	100: {
		stem: 32,
		bar: 32,
		dense: 32,
		nip: 0,
		round: 250,
		turn: 160,
		join: 160,
		slant: 432,
		wedge: 300,
		divot: 130,
		trim: 0,
		bowl: 130,
		waist: 40,
		step: 86,
		dot: [64, 64, 1056],
		sides: {
			a: [95, 140],
			b: [145, 138],
			c: [90, 80],
			d: [138, 145],
			e: [102, 95],
			f: [80, 80],
			g: [125, 125],
			h: [145, 145],
			i: [70, 70],
			j: [110, 180],
			k: [138, 78],
			l: [55, 55],
			m: [112, 112],
			n: [145, 145],
			o: [90, 90],
			p: [145, 138],
			q: [138, 145],
			r: [85, 70],
			s: [92, 92],
			t: [80, 85],
			u: [145, 145],
			v: [130, 100],
			w: [110, 85],
			x: [46, 46],
			y: [135, 122],
			z: [77, 77],
		},
	},
	400: {
		stem: 128,
		bar: 112,
		dense: 104,
		nip: 10,
		round: 270,
		turn: 160,
		join: 140,
		slant: 400,
		wedge: 250,
		divot: 90,
		trim: 60,
		bowl: 110,
		waist: 66,
		step: 86,
		dot: [168, 152, 1068],
		sides: {
			a: [80, 112],
			b: [122, 115],
			c: [66, 68],
			d: [115, 122],
			e: [86, 80],
			f: [62, 62],
			g: [106, 104],
			h: [122, 122],
			i: [52, 52],
			j: [95, 130],
			k: [115, 62],
			l: [42, 42],
			m: [86, 86],
			n: [122, 122],
			o: [69, 69],
			p: [122, 115],
			q: [115, 122],
			r: [62, 52],
			s: [74, 74],
			t: [60, 70],
			u: [122, 122],
			v: [112, 80],
			w: [88, 70],
			x: [45, 45],
			y: [112, 102],
			z: [95, 95],
		},
	},
}

/**
 * Letters with little ink get slightly heavier strokes and dense ones slightly
 * lighter, so that a block of text has one grey.
 */
const HEFT = { sparse: 1.05, dense: 0.96 }
const SPARSE = "cfijlrtv"
const DENSE = "abdegpqsy"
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
const BLACK_NIP = 30

export function draw(weight: Weight): Record<string, Letter> {
	const { stem: v, bar: h, round, turn, join, trim } = weight
	/** What a diagonal stroke covers of a horizontal or vertical line. */
	const cover = (stem: number, bar: number) =>
		Math.round(((stem + bar) / 2) * Math.SQRT2)
	const across = cover(v, h)
	/** The cut inside a corner whose outside has this cut. */
	const inside = (cut: number) => cut + across - v - h
	/** The cut under a stroke that leaves a stem on a diagonal. */
	const under = join + across - h
	/** The bar in the middle, on the center of black's. */
	const [low, high] = [MIDDLE - h / 2, MIDDLE + h / 2]
	/** The outer edges of a letter. */
	const edges = (letter: string) => {
		const [left, right] = weight.sides[letter]!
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
					[r - v, h, under],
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
					[l + v, h, inside(round)],
					[r - 30, h],
					[r - 30, 0],
					[l, 0, round],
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
					[s + TOP - X - h + across, TOP - h, 0],
					[s + across, X, 0],
					[r - 40, X],
					[r - 40, X - h],
					[s + v, X - h],
					[s + v, 0],
				],
			],
		}
	}

	/** The outline of `g` from its ear to the bottom of its bowl, and the link. */
	const { bowl, waist: end, step } = weight
	const bend = across - v
	const elbow = end - step
	/** The left side of the link and foot, from the inside to the bowl. */
	const link = (l: number, r: number): readonly Light[] => [
		[
			[l + step + v, bowl],
			[l + step + v, end - bend],
		],
		[
			[l + v, elbow - bend],
			[l + v, FOOT + h],
		],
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

	/** Black's ear is a wedge. Here the right stem just goes on upward. */
	function g(): Letter {
		const [l, r] = edges("g")
		return {
			parts: [
				[
					[l, X],
					[r - v, X, 0],
					[r - v, EAR],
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
					[to, h, inside(round)],
					[r, h],
					[r, 0],
					[from, 0, round],
					[from, top - h],
					[l, top - h],
				],
			],
		}
	}
	const dotted = (letter: Letter, center: number): Letter => {
		const [width, height, y] = weight.dot
		const [l, r] = [center - width / 2, center + width / 2]
		const [b, t] = [y - height / 2, y + height / 2]
		const box: Light[] = [
			[l, b],
			[l, t],
			[r, t],
			[r, b],
		]
		return { ...letter, parts: [...letter.parts, box] }
	}

	/** Its foot goes out to the right of the stem, like that of `g` to the left. */
	function j(): Letter {
		const [l, r] = edges("j")
		const out = 60
		const [from, to] = [r - out - v, r - out]
		return dotted(
			{
				parts: [
					[
						[l, X],
						[to, X],
						[to, end, 0],
						[to, end, 0],
						[to, end, 0],
						[r, end - out, 0],
						[r, FOOT],
						[l, FOOT],
						[l, FOOT + h],
						[
							[r - v, FOOT + h],
							[r - v, end - out - bend],
						],
						[
							[from, end - bend],
							[from, X - h],
						],
						[l, X - h],
					],
				],
			},
			from + v / 2,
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

	function m(): Letter {
		const [l, r] = edges("m")
		const { dense: v, divot } = weight
		const [from, to] = [500 - v / 2, 500 + v / 2]
		const under = divot + cover(v, v) - 1.5 * v
		return {
			parts: [
				[
					[l, 0],
					[l, X],
					[500 - divot, X, 0],
					[500, X - divot, 0],
					[500, X - divot, 0],
					[500 + divot, X, 0],
					[r, X],
					[r, 0],
					[r - v, 0],
					[r - v, X - v],
					[to, X - v, under],
					[to, 200],
					[from, 200],
					[from, X - v, under],
					[l + v, X - v],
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
					[s + v, h, inside(round)],
					[r, h],
					[r, 0],
					[s, 0, round],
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
	function vee(): Letter {
		const [l, r] = edges("v")
		const { slant } = weight
		return {
			parts: [
				[
					[l, 0],
					[l, X],
					[l + v, X],
					[l + v, h],
					[r - v, h, inside(slant)],
					[r - v, X],
					[r, X],
					[r, 0, slant],
				],
			],
		}
	}

	function w(): Letter {
		const [l, r] = edges("w")
		const { dense: v, wedge } = weight
		const middle = Math.round((l + r) / 2)
		return {
			parts: [
				[
					[l, 0],
					[l, X],
					[l + v, X],
					[l + v, v],
					[middle - v / 2, v],
					[middle - v / 2, X],
					[middle + v / 2, X],
					[middle + v / 2, v],
					[r - v, v, wedge + cover(v, v) - 2 * v],
					[r - v, X],
					[r, X],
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
		const [knee, inner, ...rest] = mirror(link(1000 - r, 1000 - l)) as [
			readonly [Point, Point],
			readonly [Point, Point],
			...Light[],
		]
		const [tip, bottom, heel, ...side] = rest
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
					[inner[1], inner[0]],
					[knee[1], knee[0]],
					[l, bowl],
				],
			],
		}
	}

	/** One diagonal through a crossbar. */
	function z(): Letter {
		const [l, r] = edges("z")
		const to = r - X + h + high
		const half: Light[] = [
			[l + 40, high],
			[to - across, high, 0],
			[r - across, X - h, 0],
			[l, X - h],
			[l, X],
			[r, X],
			[r, X - h, 0],
			[to, high, 0],
			[to, high, 0],
			[r - 40, high],
		]
		const turned = half.map((at): Light => {
			const [x, y, cut] = at as Vertex
			return cut === undefined ? [1000 - x, X - y] : [1000 - x, X - y, cut]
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
		i: dotted(hook("i", X), 500),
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
	}
}

/** A black letter in one piece, with the dot of `i` and `j`. */
function heavy(character: string) {
	if (character !== "i" && character !== "j") {
		return glyphs[character] ?? drawn(character)
	}
	const dot = glyphs["dotaccentcomb"]!.parts![0]!
	const shift = character === "j" ? 195 : 0
	return {
		parts: [
			glyphs[`${character}dotless`]!.parts![0]!,
			dot.map(([x, y]): Vertex => [x + shift, y]),
		],
	}
}

/** The points of a lighter outline, one for each point of the black one. */
function follow(
	black: readonly Vertex[],
	light: readonly Light[],
	nip: number,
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
	return cuts(black, BLACK_NIP).flatMap((cut, index): Point[] => {
		if (cut === 0) return [near(index, 0)]
		const at = light[index]!
		if (typeof at[0] !== "number") return [...(at as readonly [Point, Point])]
		const own = [near(index - 1, 1), at as Vertex, near(index + 1, 0)]
		return corner(own, 1, (at as Vertex)[2] ?? nip)
	})
}

/** Every outline of a letter at 100, 400 and 900. */
export function masters(character: string) {
	const black = heavy(character)
	const letters = [WEIGHTS[100], WEIGHTS[400]].map(
		(weight) =>
			[weight.nip, draw(weigh(weight, character))[character]!] as const,
	)
	const every = (kind: "parts" | "holes") =>
		(black[kind] ?? []).map((outline, index) => [
			...letters.map(([nip, letter]) =>
				follow(outline, letter[kind]![index]!, nip),
			),
			follow(outline, outline, BLACK_NIP),
		])
	return { parts: every("parts"), holes: every("holes") }
}

if (import.meta.main) {
	console.log(
		JSON.stringify(
			Object.fromEntries(
				Object.keys(WEIGHTS[100].sides).map((character) => [
					character,
					masters(character),
				]),
			),
		),
	)
}
