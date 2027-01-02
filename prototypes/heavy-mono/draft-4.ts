import type { Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const ASC = 1152
const DESC = -280

/** The two kinds of corner: a nip everywhere, or a cut where a stroke turns. */
const NIP = 30
const CUT = 240
/** Inside a wide opening, a smaller parallel cut answers the outside one. */
const ECHO = 60

/** Bar and slot edges, splitting the x-height 26/12/24/12/26. */
const LOW = [224, 328] as const
const HIGH = [536, 640] as const
const SPINE = 270
const NEAR = L + SPINE
const FAR = R - SPINE
/** Height of the flag and foot of `l`. */
const CAP = 400
/** Notches end in a short flat, `CREASE` wide. */
const CREASE = 36
const NOTCH = 764
/** Underside of the arch in `h` and `n`. */
const ROOF = 584

/** Theia's ear, leaning on the same 45-degree line as every other cut. */
const EAR: readonly Vertex[] = [
	[584, X, 0],
	[760, 1040],
	[R, 1040],
]

/**
 * Corners and two-stem letters follow Helghast lettering. `opening` is the
 * width between the stems of `h` and `n` and across the bowls of `d`, `g`
 * and `o`; `corner` is the cut on `o`, and `ear` is the top right of `g`.
 */
export function drawDraft4(
	opening: number,
	corner: number = CUT,
	ear: readonly Vertex[] = EAR,
): Draft {
	const S = 500 - opening / 2
	const I = 500 + opening / 2
	const rise = X - NOTCH
	const arch = (top: number): Vertex[] => [
		[L, 0],
		[L, top],
		[S, top],
		[S, NOTCH],
		[S + NIP + CREASE, NOTCH, 0],
		[S + NIP + CREASE + rise, X, 0],
		[R, X, CUT],
		[R, 0],
		[I, 0],
		[I, ROOF, ECHO],
		[S, ROOF],
		[S, 0],
	]
	const bowl = (bottom: number, cuts: readonly number[]): Vertex[] => [
		[S, bottom, cuts[0]!],
		[S, HIGH[1], cuts[1]!],
		[I, HIGH[1], cuts[2]!],
		[I, bottom, cuts[3]!],
	]
	const o = corner > NIP ? ECHO : NIP
	return {
		nip: NIP,
		outlines: {
			h: arch(ASC),
			n: arch(X),
			a: [
				[R, 0],
				[L, 0],
				[L, HIGH[0], CUT],
				[FAR, HIGH[0]],
				[FAR, HIGH[1]],
				[60, HIGH[1]],
				[60, X],
				[R, X, CUT],
			],
			d: [
				[L, 0],
				[L, X, CUT],
				[I - NIP - CREASE - rise, X, 0],
				[I - NIP - CREASE, NOTCH, 0],
				[I, NOTCH],
				[I, ASC],
				[R, ASC],
				[R, 0],
			],
			g: [
				[L, X],
				...ear,
				[R, 54, CUT],
				[380, 54],
				[380, -50],
				[R, -50],
				[R, DESC],
				[L, DESC],
				[L, 12, 0],
				[116, 98, 0],
				[116, 134, 0],
				[L, 220, 0],
			],
			l: [
				[L, ASC],
				[730, ASC],
				[730, CAP, ECHO],
				[R, CAP],
				[R, 0],
				[270, 0, CUT],
				[270, ASC - CAP],
				[L, ASC - CAP],
			],
			o: [
				[L, 0, corner],
				[L, X, corner],
				[R, X, corner],
				[R, 0, corner],
			],
			v: [
				[20, X],
				[20, 600, 0],
				[290, 0, 0],
				[710, 0, 0],
				[980, 600, 0],
				[980, X],
				[I, X],
				[I, 560, 0],
				[500 + CREASE, 340, 0],
				[500 - CREASE, 340, 0],
				[S, 560, 0],
				[S, X],
			],
			e: [
				[L, X],
				[R, X],
				[R, LOW[1], CUT],
				[NEAR, LOW[1]],
				[NEAR, LOW[0]],
				[940, LOW[0]],
				[940, 0],
				[L, 0, CUT],
			],
			s: [
				[60, 0],
				[R, 0],
				[R, HIGH[0], CUT],
				[NEAR, HIGH[0]],
				[NEAR, HIGH[1]],
				[940, HIGH[1]],
				[940, X],
				[L, X],
				[L, LOW[1], CUT],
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
						[NEAR, LOW[1]],
						[FAR, LOW[1]],
						[FAR, LOW[0]],
					],
				},
				d: { slot: bowl(LOW[0], [NIP, ECHO, NIP, NIP]) },
				e: {
					slot: [
						[NEAR, HIGH[0]],
						[NEAR, HIGH[1]],
						[FAR, HIGH[1]],
						[FAR, HIGH[0]],
					],
				},
				g: { slot: bowl(279, [NIP, NIP, NIP, ECHO]) },
				o: { slot: bowl(LOW[0], [o, o, o, o]) },
			},
		},
	}
}

export const draft4 = drawDraft4(220)
