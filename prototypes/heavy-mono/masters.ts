/**
 * Sketches of two lighter masters for Ferox, 100 and 400, that match the black
 * letters corner for corner.
 *
 * Every vertex here belongs to the vertex at the same place in the black letter.
 * Where black has a nip, these have two points that can open into a whole
 * diagonal, so the weights interpolate and a slot unfolds into a counter.
 *
 *     node prototypes/heavy-mono/masters.ts [angled|square|straight] > masters.json
 */
import { drawn } from "./ferox/shapes.ts"
import { corner, cuts, type Point, type Vertex } from "./geometry.ts"

/** A corner with its cut, or both points of the corner. */
type Light = Vertex | readonly [Point, Point]
type Letter = Readonly<{
	parts: readonly (readonly Light[])[]
	holes?: readonly (readonly Light[])[]
}>
/** The link and foot of `g`, which are not settled. */
export type Foot = "angled" | "square" | "straight"

export interface Weight {
	/** Widths of vertical and horizontal strokes. */
	readonly stem: number
	readonly bar: number
	readonly nip: number
	/** Cuts of round corners, of turns, and of joins with a stem. */
	readonly round: number
	readonly turn: number
	readonly join: number
	/** The long diagonal of `v`. */
	readonly slant: number
	/** How far the sidebearings are from those of 100 to those of black. */
	readonly spread: number
	/** The bottom of the bowl of `g`, and where its waist ends. */
	readonly bowl: number
	readonly waist: number
}

export const WEIGHTS: Readonly<Record<100 | 400, Weight>> = {
	100: {
		stem: 32,
		bar: 32,
		nip: 0,
		round: 250,
		turn: 160,
		join: 160,
		slant: 432,
		spread: 0,
		bowl: 130,
		waist: 40,
	},
	400: {
		stem: 128,
		bar: 112,
		nip: 10,
		round: 270,
		turn: 160,
		join: 140,
		slant: 400,
		spread: 0.35,
		bowl: 110,
		waist: 66,
	},
}

const X = 864
const TOP = 1152
const EAR = 1040
const FOOT = -280
const BLACK_NIP = 30

export function draw(
	weight: Weight,
	foot: Foot = "angled",
): Record<string, Letter> {
	const { stem: v, bar: h, round, turn, join, slant } = weight
	/** What a diagonal stroke covers of a horizontal or vertical line. */
	const across = Math.round(((v + h) / 2) * Math.SQRT2)
	/** The cut inside a corner whose outside has this cut. */
	const inside = (cut: number) => cut + across - v - h
	/** The cut under a stroke that leaves a stem on a diagonal. */
	const under = join + across - h
	/** The bar in the middle, on the center of black's. */
	const [low, high] = [432 - h / 2, 432 + h / 2]
	const between = (light: number, black: number) =>
		Math.round(light + (black - light) * weight.spread)
	const sides = (
		left: readonly [number, number],
		right: readonly [number, number],
	) => [between(...left), 1000 - between(...right)] as const

	const arch = (top: number): readonly Light[] => {
		const [l, r] = sides([150, 80], [150, 80])
		return [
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
		]
	}

	function a(): Letter {
		const [l, r] = sides([110, 60], [160, 60])
		const top = between(140, 90)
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
					[top, X - h],
					[top, X],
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

	function d(): Letter {
		const [l, r] = sides([110, 80], [150, 80])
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
		const [l, r] = sides([100, 60], [100, 60])
		const end = 1000 - between(130, 90)
		return {
			parts: [
				[
					[l, X],
					[r, X],
					[r, low, turn],
					[l + v, low],
					[l + v, h, inside(round)],
					[end, h],
					[end, 0],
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

	/** Black's ear is a wedge. Here the right stem just goes on upward. */
	function g(): Letter {
		const [l, r] = sides([110, 65], [110, 53])
		const { bowl, waist: end } = weight
		const step = 86
		const waist = l + step
		const elbow = end - step
		const bend = across - v
		/** The three corners at the left of the link and foot, from the inside. */
		const link: Record<Foot, readonly [Light, Light, Light, Vertex]> = {
			angled: [
				[
					[waist + v, bowl],
					[waist + v, end - bend],
				],
				[
					[l + across, elbow],
					[l + across + elbow - FOOT - h, FOOT + h],
				],
				[
					[l + elbow - FOOT, FOOT],
					[l, elbow],
				],
				[l, elbow, 0],
			],
			square: [
				[
					[waist + v, bowl],
					[waist + v, end - bend],
				],
				[
					[l + v, elbow - bend],
					[l + v, FOOT + h],
				],
				[l, FOOT],
				[l, elbow, 0],
			],
			straight: [
				[waist + v, bowl],
				[waist + v, FOOT + h, inside(turn)],
				[waist, FOOT, turn],
				[waist, end, 0],
			],
		}
		const [under, inner, outer, knee] = link[foot]
		return {
			parts: [
				[
					[l, X],
					[r - v, X, 0],
					[r - v, EAR],
					[r, EAR],
					[r, bowl, turn],
					under,
					inner,
					[r, FOOT + h],
					[r, FOOT],
					outer,
					knee,
					[waist, end, 0],
					[waist, bowl + h / 2, 0],
					[l, bowl + h / 2 + step, 0],
				],
			],
			holes: [
				[
					[l + v, bowl + h, step + across - v - h / 2],
					[l + v, X - h],
					[r - v, X - h],
					[r - v, bowl + h, inside(turn)],
				],
			],
		}
	}

	function l(): Letter {
		const [left, right] = sides([70, 30], [70, 30])
		const [from, to] = [500 - v / 2, 500 + v / 2]
		return {
			parts: [
				[
					[left, TOP],
					[to, TOP],
					[to, h, inside(round)],
					[right, h],
					[right, 0],
					[from, 0, round],
					[from, TOP - h],
					[left, TOP - h],
				],
			],
		}
	}

	function o(): Letter {
		const [l, r] = sides([90, 30], [90, 30])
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

	function s(): Letter {
		const [l, r] = sides([110, 43], [110, 43])
		const [from, to] = sides([130, 73], [130, 73])
		return {
			parts: [
				[
					[from, 0],
					[r, 0],
					[r, high, turn],
					[l + v, high, inside(turn)],
					[l + v, X - h],
					[to, X - h],
					[to, X],
					[l, X],
					[l, low, turn],
					[r - v, low, inside(turn)],
					[r - v, h],
					[from, h],
				],
			],
		}
	}

	/** The long diagonal tells it from `u`. */
	function vee(): Letter {
		const [l, r] = sides([110, 80], [110, 30])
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

	return {
		a: a(),
		d: d(),
		e: e(),
		g: g(),
		h: { parts: [arch(TOP)] },
		l: l(),
		n: { parts: [arch(X)] },
		o: o(),
		s: s(),
		v: vee(),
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
export function masters(character: string, foot?: Foot) {
	const black = drawn(character)
	const letters = [WEIGHTS[100], WEIGHTS[400]].map(
		(weight) => [weight.nip, draw(weight, foot)[character]!] as const,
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
	const foot = (process.argv[2] ?? "angled") as Foot
	console.log(
		JSON.stringify(
			Object.fromEntries(
				Object.keys(draw(WEIGHTS[100])).map((character) => [
					character,
					masters(character, foot),
				]),
			),
		),
	)
}
