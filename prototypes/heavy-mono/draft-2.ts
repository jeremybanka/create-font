import type { Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const ASC = 1152
const DESC = -280
const V = 380
/** Inner edges of the left and right stems. */
const S = L + V
const I = R - V
const BIG = 240
const SMALL = 70

/** All four corners of `o`: a big cut on any one reads as "a", "D" or "ø". */
const EVEN = 150

/** Theia's arch leaves the stem on a slope, so the slot roof slants. */
const arch = (top: number): Vertex[] => [
	[L, 0],
	[L, top],
	[S, top],
	[S, 738, 0],
	[S + 126, X, 0],
	[R, X, BIG],
	[R, 0],
	[I, 0],
	[I, 610, 50],
	[S, 540, 40],
	[S, 0],
]

/**
 * Helghast first. Letters fill the cell and stay square, and each gets one
 * big 45-degree cut where Theia's stroke turns, except the symmetrical `o`
 * and `v`. Open counters are slots. Closed counters are punched holes
 * (`round`) or nipped slots (`cut`).
 */
export const draft2: Draft = {
	nip: 34,
	outlines: {
		h: arch(ASC),
		n: arch(X),
		a: [
			[R, 0],
			[I, 0],
			[I, 90, 0],
			[I - 90, 0, 0],
			[L, 0, SMALL],
			[L, 392, 90],
			[700, 566],
			[700, 634],
			[80, 634],
			[80, X],
			[R, X, BIG],
		],
		d: [
			[L, 0, SMALL],
			[L, X, BIG],
			[I - 126, X, 0],
			[I, 738, 0],
			[I, ASC],
			[R, ASC],
			[R, 0],
			[I, 0],
			[I, 90, 0],
			[I - 90, 0, 0],
		],
		g: [
			[L, X, SMALL],
			[560, X, 0],
			[645, 1040],
			[R, 1040],
			[887, X, 0],
			[R, 780, 0],
			[R, 50, BIG],
			[400, 50],
			[367, -20],
			[R, -20],
			[934, DESC],
			[L, DESC, 90],
			[L, -70, 0],
			[150, 150, 0],
			[L, 270, 0],
		],
		l: [
			[L, ASC],
			[730, ASC],
			[730, 272, 50],
			[R, 272],
			[R, 0],
			[270, 0, BIG],
			[270, 880, 50],
			[L, 880],
		],
		o: [
			[L, 0, EVEN],
			[L, X, EVEN],
			[R, X, EVEN],
			[R, 0, EVEN],
		],
		v: [
			[20, X],
			[20, 600, 0],
			[290, 0, 0],
			[710, 0, 0],
			[980, 600, 0],
			[980, X],
			[600, X],
			[600, 560, 0],
			[530, 340, 0],
			[470, 340, 0],
			[400, 560, 0],
			[400, X],
		],
		e: [
			[L, 0, BIG],
			[L, X, SMALL],
			[R, X, 110],
			[R, 510, 70],
			[300, 308],
			[300, 240],
			[R, 240],
			[R - 36, 0],
		],
		s: [
			[60, 0],
			[R, 0, SMALL],
			[R, 566, 150],
			[300, 566],
			[300, 636],
			[940, 636],
			[940, X],
			[L, X, SMALL],
			[L, 298, 150],
			[700, 298],
			[700, 228],
			[60, 228],
		],
	},
	counters: {
		round: {
			a: { hole: [395, 244, 104] },
			d: { hole: [480, 432, 124] },
			g: { hole: [500, 462, 124] },
			o: { hole: [500, 432, 146] },
			e: { hole: [530, 604, 104] },
		},
		cut: {
			a: {
				slot: [
					[250, 172, 24],
					[250, 256],
					[550, 340],
					[550, 172],
				],
			},
			d: {
				slot: [
					[440, 226],
					[440, 638, 90],
					[590, 638],
					[590, 226],
				],
			},
			g: {
				slot: [
					[425, 290],
					[425, 640],
					[575, 640],
					[575, 290, 90],
				],
			},
			o: {
				slot: [
					[425, 216],
					[425, 648],
					[575, 648],
					[575, 216],
				],
			},
			e: {
				slot: [
					[380, 520],
					[380, 676],
					[680, 676],
					[680, 604, 24],
				],
			},
		},
	},
}
