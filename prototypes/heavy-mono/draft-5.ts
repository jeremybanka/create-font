import { draft4 } from "./draft-4.ts"
import type { Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const ASC = 1152
const CUT = 240
const ECHO = 60
/** Bar and slot edges, splitting the x-height 26/12/24/12/26. */
const LOW = [224, 328] as const
const HIGH = [536, 640] as const
const SLOT = 104
/** Edges of the opening that `h`, `n`, `d`, `g` and `o` share. */
const S = 390
const I = 610

export interface Shapes {
	/** Cut on the lower right of `v` and `w`. */
	readonly cut: number
	/** Right half of `k`, from its top left to its bottom left corner. */
	readonly arms: readonly Vertex[]
	/** Flag and foot height, and stem width, of `l`. */
	readonly cap: number
	readonly stem: number
}

const K_STEM = 300
const K_ARMS = L + K_STEM + SLOT

/** A notch from the right, `depth` deep, that ends in a flat `wall` high. */
export const notchedArms = (depth: number, wall = 36): Vertex[] => [
	[K_ARMS, X],
	[R, X],
	[R, (X + wall) / 2 + depth, 0],
	[R - depth, (X + wall) / 2, 0],
	[R - depth, (X - wall) / 2, 0],
	[R, (X - wall) / 2 - depth, 0],
	[R, 0],
	[K_ARMS, 0],
]

/** The Helghast letter itself: two bars joined by a spine. */
export const barredArms: Vertex[] = [
	[K_ARMS, X],
	[R, X],
	[R, HIGH[1]],
	[K_ARMS + 270, HIGH[1]],
	[K_ARMS + 270, LOW[0]],
	[R, LOW[0]],
	[R, 0],
	[K_ARMS, 0],
]

const W_STEM = (R - L - 2 * SLOT) / 3
const FLOOR = 320

/**
 * Adds `w` and `k`, and breaks `v` from Theia's skeleton: `v` and `w` are cups
 * with a cut lower right corner, and `k` is a Helghast letter with a flat
 * crossbar.
 */
export const drawDraft5 = ({ cut, arms, cap, stem }: Shapes): Draft => ({
	...draft4,
	outlines: {
		...draft4.outlines,
		k: [
			[L, 0],
			[L, ASC],
			[L + K_STEM, ASC],
			[L + K_STEM, HIGH[0]],
			[K_ARMS, HIGH[0]],
			...arms,
			[K_ARMS, LOW[1]],
			[L + K_STEM, LOW[1]],
			[L + K_STEM, 0],
		],
		l: [
			[L, ASC],
			[500 + stem / 2, ASC],
			[500 + stem / 2, cap, ECHO],
			[R, cap],
			[R, 0],
			[500 - stem / 2, 0, CUT],
			[500 - stem / 2, ASC - cap],
			[L, ASC - cap],
		],
		v: [
			[L, 0],
			[L, X],
			[S, X],
			[S, LOW[0]],
			[I, LOW[0], ECHO],
			[I, X],
			[R, X],
			[R, 0, cut],
		],
		w: [
			[L, 0],
			[L, X],
			[L + W_STEM, X],
			[L + W_STEM, FLOOR],
			[L + W_STEM + SLOT, FLOOR],
			[L + W_STEM + SLOT, X],
			[R - W_STEM - SLOT, X],
			[R - W_STEM - SLOT, FLOOR],
			[R - W_STEM, FLOOR],
			[R - W_STEM, X],
			[R, X],
			[R, 0, cut],
		],
	},
})

export const draft5 = drawDraft5({
	cut: 320,
	arms: barredArms,
	cap: 320,
	stem: 360,
})
