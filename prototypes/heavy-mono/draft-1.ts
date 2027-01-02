import type { Draft, Vertex } from "./geometry.ts"

const L = 40
const R = 960
const X = 864
const ASC = 1152
const DESC = -280
const V = 360

/** Theia's arch leaves the stem on a slope, so the slot roof slants. */
const arch = (top: number): Vertex[] => [
	[L, 0],
	[L, top],
	[L + V, top],
	[L + V, 776, 0],
	[L + V + 88, X, 0],
	[R, X, 200],
	[R, 0],
	[R - V, 0],
	[R - V, 624, 56],
	[L + V, 556, 40],
	[L + V, 0],
]

/**
 * Crosley first: octagonal outsides and punched holes, with Helghast slots
 * and nips, on Theia's skeletons.
 */
export const draft1: Draft = {
	nip: 24,
	outlines: {
		h: arch(ASC),
		n: arch(X),
		a: [
			[R, 0],
			[R - V, 0],
			[R - V, 80, 0],
			[R - V - 80, 0, 0],
			[L, 0, 150],
			[L, 404, 96],
			[670, 572],
			[670, 640],
			[100, 640],
			[100, X],
			[R, X, 200],
		],
		d: [
			[L, 0, 200],
			[L, X, 200],
			[R - V - 88, X, 0],
			[R - V, 776, 0],
			[R - V, ASC],
			[R, ASC],
			[R, 0],
			[R - V, 0],
			[R - V, 80, 0],
			[R - V - 80, 0, 0],
		],
		g: [
			[L, X, 200],
			[590, X, 0],
			[670, 1034],
			[R, 1034],
			[846, 778, 0],
			[R, 664, 0],
			[R, 50, 200],
			[410, 50],
			[368, -40],
			[R, -40],
			[930, DESC],
			[L, DESC, 110],
			[L, -90, 0],
			[144, 146, 0],
			[L, 250, 0],
		],
		l: [
			[L, ASC],
			[680, ASC],
			[680, 230, 60],
			[R, 230],
			[R, 0],
			[320, 0, 180],
			[320, 922, 60],
			[L, 922],
		],
		o: [
			[L, 0, 220],
			[L, X, 220],
			[R, X, 220],
			[R, 0, 220],
		],
		v: [
			[10, X],
			[372, X],
			[470, 372, 0],
			[530, 372, 0],
			[628, X],
			[990, X],
			[700, 0, 0],
			[300, 0, 0],
		],
		e: [
			[L, 0, 220],
			[L, X, 220],
			[R, X, 200],
			[R, 498, 56],
			[320, 306],
			[320, 232],
			[R, 232],
			[R - 40, 0],
		],
		s: [
			[80, 0],
			[R, 0, 180],
			[R, 514, 110],
			[310, 566],
			[310, 640],
			[920, 640],
			[920, X],
			[L, X, 180],
			[L, 350, 110],
			[690, 298],
			[690, 224],
			[80, 224],
		],
	},
	counters: {
		round: {
			a: { hole: [395, 248, 106] },
			d: { hole: [480, 432, 128] },
			g: { hole: [500, 457, 128] },
			o: { hole: [500, 432, 150] },
			e: { hole: [540, 604, 106] },
		},
	},
}
