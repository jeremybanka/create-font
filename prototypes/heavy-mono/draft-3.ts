import { draft2 } from "./draft-2.ts"
import type { Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const ASC = 1152
const DESC = -280
const BIG = 240
const MEDIUM = 150
const SMALL = 70

/**
 * Dense Helghast letters split their height 26/12/24/12/26: near-equal bars,
 * with every slot half a bar. These are the edges of those bands at Theia's
 * x-height.
 */
const LOW = [224, 328] as const
const HIGH = [536, 640] as const
/** Slots cut about three quarters of the way across and leave a thin spine. */
const SPINE = 240
const NEAR = L + SPINE
const FAR = R - SPINE
/** Vertical counters are as wide as horizontal slots are tall. */
const BORE = [448, 552] as const
/** Height of the flag and foot of `l`. */
const CAP = 400

const bore = (bottom: number, top: number): Vertex[] => [
	[BORE[0], bottom],
	[BORE[0], top],
	[BORE[1], top],
	[BORE[1], bottom],
]

/** Slotted counters only, with space divided the way Helghast letters do it. */
export const draft3: Draft = {
	nip: draft2.nip,
	outlines: {
		...draft2.outlines,
		a: [
			[R, 0],
			[L, 0, SMALL],
			[L, HIGH[0], BIG],
			[FAR, HIGH[0]],
			[FAR, HIGH[1]],
			[60, HIGH[1]],
			[60, X],
			[R, X, BIG],
		],
		e: [
			[L, X, SMALL],
			[R, X, SMALL],
			[R, LOW[1], BIG],
			[NEAR, LOW[1]],
			[NEAR, LOW[0]],
			[940, LOW[0]],
			[940, 0],
			[L, 0, BIG],
		],
		g: [
			[L, X, SMALL],
			[560, X, 0],
			[645, 1040],
			[R, 1040],
			[887, X, 0],
			[R, 780, 0],
			[R, 54, BIG],
			[400, 54],
			[352, -50],
			[R, -50],
			[940, DESC],
			[L, DESC, 90],
			[L, -70, 0],
			[150, 150, 0],
			[L, 270, 0],
		],
		l: [
			[L, ASC],
			[730, ASC],
			[730, CAP, 50],
			[R, CAP],
			[R, 0],
			[270, 0, BIG],
			[270, ASC - CAP, 50],
			[L, ASC - CAP],
		],
		s: [
			[60, 0],
			[R, 0, SMALL],
			[R, HIGH[0], MEDIUM],
			[NEAR, HIGH[0]],
			[NEAR, HIGH[1]],
			[940, HIGH[1]],
			[940, X],
			[L, X, SMALL],
			[L, LOW[1], MEDIUM],
			[FAR, LOW[1]],
			[FAR, LOW[0]],
			[60, LOW[0]],
		],
	},
	counters: {
		cut: {
			a: {
				slot: [
					[NEAR, LOW[0]],
					[NEAR, LOW[1], SMALL],
					[FAR, LOW[1]],
					[FAR, LOW[0]],
				],
			},
			d: { slot: bore(LOW[0], HIGH[1]) },
			e: {
				slot: [
					[NEAR, HIGH[0]],
					[NEAR, HIGH[1]],
					[FAR, HIGH[1]],
					[FAR, HIGH[0], SMALL],
				],
			},
			g: { slot: bore(279, HIGH[1]) },
			o: { slot: bore(LOW[0], HIGH[1]) },
		},
	},
}
