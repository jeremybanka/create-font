import { arms, drawDraft8, joins } from "./draft-8.ts"
import type { Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const MIDDLE = 160
const LOW = [224, 328] as const
const HIGH = [536, 640] as const
const CREASE = 36
const RISE = 100

const draft8 = drawDraft8(
	joins.diagonal,
	arms["Notch of 250, middle corners cut"],
)

export interface Shapes {
	/** Depth of the four notches of `x`. */
	readonly nick: number
	/** Outer cut on `a` and `e`. */
	readonly corner: number
	/** Left end of the notch at the foot of `a`, or none. */
	readonly foot: boolean
	/** Top right of `g`, from the end of its flat top. */
	readonly ear: readonly Vertex[]
}

export const ears = {
	leaning: [
		[584, X, 0],
		[760, 1040],
		[R, 1040],
	],
	square: [
		[610, X],
		[610, 1040],
		[R, 1040],
	],
	none: [[R, X]],
} satisfies Record<string, readonly Vertex[]>

const x = (nick: number): Vertex[] => {
	const [near, far] = [500 - CREASE / 2, 500 + CREASE / 2]
	const [low, high] = [X / 2 - CREASE / 2, X / 2 + CREASE / 2]
	return [
		[L, X],
		[near - nick, X, 0],
		[near, X - nick, 0],
		[far, X - nick, 0],
		[far + nick, X, 0],
		[R, X],
		[R, high + nick, 0],
		[R - nick, high, 0],
		[R - nick, low, 0],
		[R, low - nick, 0],
		[R, 0],
		[far + nick, 0, 0],
		[far, nick, 0],
		[near, nick, 0],
		[near - nick, 0, 0],
		[L, 0],
		[L, low - nick, 0],
		[L + nick, low, 0],
		[L + nick, high, 0],
		[L, high + nick, 0],
	]
}

export const drawDraft9 = ({ nick, corner, foot, ear }: Shapes): Draft => {
	// the roof is 40 deeper, to make up for the notch in it
	const m = draft8.outlines["m"]!.map(([x, y]): Vertex => [
		x,
		y === 564 ? 524 : y,
	])
	const top = m.findIndex(([x, y]) => x === R && y === X)
	const g = draft8.outlines["g"]!
	return {
		...draft8,
		outlines: {
			...draft8.outlines,
			a: [
				[R, 0],
				// the join of `d` and `q`, so the stem shows below the bowl
				...(foot
					? ([
							[700, 0],
							[700, RISE],
							[634, RISE, 0],
							[534, 0, 0],
						] as const)
					: []),
				[L, 0],
				[L, HIGH[0], MIDDLE],
				[660, HIGH[0]],
				[660, HIGH[1]],
				[60, HIGH[1]],
				[60, X],
				[R, X, corner],
			],
			e: [
				[L, X],
				[R, X],
				[R, LOW[1], MIDDLE],
				[340, LOW[1]],
				[340, LOW[0]],
				[940, LOW[0]],
				[940, 0],
				[L, 0, corner],
			],
			g: [g[0]!, ...ear, ...g.slice(4)],
			m: [
				...m.slice(0, top),
				[500 - CREASE / 2 - RISE, X, 0],
				[500 - CREASE / 2, X - RISE, 0],
				[500 + CREASE / 2, X - RISE, 0],
				[500 + CREASE / 2 + RISE, X, 0],
				...m.slice(top),
			],
			x: x(nick),
		},
	}
}

export const shapes9: Shapes = {
	nick: 220,
	corner: 280,
	foot: true,
	ear: ears.leaning,
}
export const draft9 = drawDraft9(shapes9)
