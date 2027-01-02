import { draft5 } from "./draft-5.ts"
import type { Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const ASC = 1152
const DESC = -280
const NIP = 30
const CUT = 240
const ECHO = 60
const CREASE = 36
/** Bar and slot edges, splitting the x-height 26/12/24/12/26. */
const LOW = [224, 328] as const
const HIGH = [536, 640] as const
const SLOT = 104
/** Edges of the opening that every two-stem letter shares. */
const S = 390
const I = 610
/** How deep the notch beside a stem goes. */
const RISE = 100
/** Underside of the dots and of the hook of `f`, one slot above the x-height. */
const OVER = X + SLOT
/** The tail of `g` and `y`: top of the tail, then the slot above it. */
const TAIL = [-50, 54] as const
/** Depth of the four notches of `x`. */
const NICK = 260
/** Stem of `f`, `r` and `t`, thinner because a bar crosses it. */
const CROSSED = 320
const LEG = (R - L - 2 * SLOT) / 3

const turned = (vertices: readonly Vertex[]): Vertex[] =>
	vertices.map(([x, y, cut]) =>
		cut === undefined ? [1000 - x, X - y] : [1000 - x, X - y, cut],
	)

const b: readonly Vertex[] = [
	[L, 0],
	[L, ASC],
	[S, ASC],
	[S, X - RISE],
	[S + NIP + CREASE, X - RISE, 0],
	[S + NIP + CREASE + RISE, X, 0],
	[R, X, CUT],
	[R, 0],
]
const bowl = (cuts: readonly [number, number, number, number]): Vertex[] => [
	[S, LOW[0], cuts[0]],
	[S, HIGH[1], cuts[1]],
	[I, HIGH[1], cuts[2]],
	[I, LOW[0], cuts[3]],
]

/** Bottoms for `u`, from its lower right corner to its lower left. */
export const us = {
	square: [
		[R, 0],
		[L, 0],
	],
	cut: [
		[R, 0],
		[L, 0, CUT],
	],
	/** `n` turned upside down. */
	notched: [
		[R, 0],
		[I, 0],
		[I, RISE],
		[I - NIP - CREASE, RISE, 0],
		[I - NIP - CREASE - RISE, 0, 0],
		[L, 0, CUT],
	],
} satisfies Record<string, readonly Vertex[]>

export interface Shapes {
	readonly u: readonly Vertex[]
	/** Height of the foot of the middle leg of `m`. */
	readonly middle: number
	/** Thickness of the arms of `c`. */
	readonly arm: number
	/** Cut on the lower left of the cup of `y`. */
	readonly cup: number
	/** Height of the flag and foot of `i`, and the foot of `t`. */
	readonly foot: number
	/** Stem width of `i` and `j`. */
	readonly stem: number
}

/** The rest of the lowercase. */
export const drawDraft6 = ({
	u,
	middle,
	arm,
	cup,
	foot,
	stem,
}: Shapes): Draft => {
	const near = 500 - stem / 2
	const far = 500 + stem / 2
	const from = 440 - CROSSED / 2
	const to = 440 + CROSSED / 2
	return {
		...draft5,
		outlines: {
			...draft5.outlines,
			b,
			c: [
				[R - NIP, 0],
				[L, 0, CUT],
				[L, X, CUT],
				[R - NIP, X],
				[R - NIP, X - arm],
				[S, X - arm, ECHO],
				[S, arm, ECHO],
				[R - NIP, arm],
			],
			f: [
				[from, 0],
				[from, HIGH[1]],
				[L, HIGH[1]],
				[L, X],
				[from, X, 0],
				[from, ASC, CUT],
				[R, ASC],
				[R, OVER],
				[to, OVER],
				[to, X],
				[R, X],
				[R, HIGH[1]],
				[to, HIGH[1]],
				[to, 0],
			],
			i: [
				[L, X],
				[far, X],
				[far, foot, ECHO],
				[R, foot],
				[R, 0],
				[near, 0, CUT],
				[near, X - foot],
				[L, X - foot],
			],
			j: [
				[130, X],
				[R - 60, X],
				[R - 60, DESC, CUT],
				[L, DESC],
				[L, TAIL[0]],
				[R - 60 - stem, TAIL[0], ECHO],
				[R - 60 - stem, X - foot],
				[130, X - foot],
			],
			m: [
				[L, 0],
				[L, X],
				[R, X, CUT],
				[R, 0],
				[R - LEG, 0],
				[R - LEG, X - 264],
				[R - LEG - SLOT, X - 264],
				[R - LEG - SLOT, middle],
				[L + LEG + SLOT, middle],
				[L + LEG + SLOT, X - 264],
				[L + LEG, X - 264],
				[L + LEG, 0],
			],
			p: turned(draft5.outlines.d!).map(([x, y, cut]): Vertex => {
				const drop = y < 0 ? DESC : y
				return cut === undefined ? [x, drop] : [x, drop, cut]
			}),
			q: turned(b).map(([x, y, cut]): Vertex => {
				const drop = y < 0 ? DESC : y
				return cut === undefined ? [x, drop] : [x, drop, cut]
			}),
			r: [
				[from, 0],
				[from, HIGH[1]],
				[L, HIGH[1]],
				[L, X],
				[to, X],
				[to, X - RISE],
				[to + NIP + CREASE, X - RISE, 0],
				[to + NIP + CREASE + RISE, X, 0],
				[R, X],
				[R, HIGH[0]],
				[to, HIGH[0], ECHO],
				[to, 0],
			],
			t: [
				[from, HIGH[1]],
				[L, HIGH[1]],
				[L, X],
				[from, X],
				[from, 1040],
				[to, 1040],
				[to, X],
				[R, X],
				[R, HIGH[1]],
				[to, HIGH[1]],
				[to, foot, ECHO],
				[R, foot],
				[R, 0],
				[from, 0, CUT],
			],
			u: [
				[L, X],
				[S, X],
				[S, LOW[0], u.at(-1)![2] === CUT ? ECHO : NIP],
				[I, LOW[0]],
				[I, X],
				[R, X],
				...u,
			],
			x: [
				[L, X],
				[500 - 18 - NICK, X, 0],
				[500 - 18, X - NICK, 0],
				[500 + 18, X - NICK, 0],
				[500 + 18 + NICK, X, 0],
				[R, X],
				[R, 450 + NICK, 0],
				[R - NICK, 450, 0],
				[R - NICK, 414, 0],
				[R, 414 - NICK, 0],
				[R, 0],
				[500 + 18 + NICK, 0, 0],
				[500 + 18, NICK, 0],
				[500 - 18, NICK, 0],
				[500 - 18 - NICK, 0, 0],
				[L, 0],
				[L, 414 - NICK, 0],
				[L + NICK, 414, 0],
				[L + NICK, 450, 0],
				[L, 450 + NICK, 0],
			],
			y: [
				[L, X],
				[S, X],
				[S, 279, cup > NIP ? ECHO : NIP],
				[I, 279],
				[I, X],
				[R, X],
				[R, DESC, CUT],
				[L, DESC],
				[L, TAIL[0]],
				[I, TAIL[0]],
				[I, TAIL[1]],
				[L, TAIL[1], cup],
			],
			z: [
				[L, X],
				[R, X],
				[R, HIGH[1], 0],
				[572, 242, 0],
				[572, LOW[0], 0],
				[R, LOW[0]],
				[R, 0],
				[L, 0],
				[L, LOW[0], 0],
				[428, 622, 0],
				[428, HIGH[1], 0],
				[L, HIGH[1]],
			],
		},
		dots: {
			i: [
				[near, OVER],
				[near, ASC],
				[far, ASC],
				[far, OVER],
			],
			j: [
				[R - 60 - stem, OVER],
				[R - 60 - stem, ASC],
				[R - 60, ASC],
				[R - 60, OVER],
			],
		},
		counters: {
			cut: {
				...draft5.counters["cut"],
				b: { slot: bowl([NIP, NIP, ECHO, NIP]) },
				p: { slot: bowl([NIP, NIP, NIP, ECHO]) },
				q: { slot: bowl([ECHO, NIP, NIP, NIP]) },
			},
		},
	}
}

export const shapes6: Shapes = {
	u: us.square,
	middle: 224,
	arm: 270,
	cup: CUT,
	foot: 270,
	stem: 360,
}
export const draft6 = drawDraft6(shapes6)
