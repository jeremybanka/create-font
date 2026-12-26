import { draft6 } from "./draft-6.ts"
import type { Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const NIP = 30
const CUT = 240
const ECHO = 60
const LOW = [224, 328] as const
const HIGH = [536, 640] as const
const SLOT = 104
const S = 390
const I = 610

const o = (tl: number, tr: number, br: number, bl: number): Draft => ({
	...draft6,
	outlines: {
		...draft6.outlines,
		o: [
			[L, 0, bl],
			[L, X, tl],
			[R, X, tr],
			[R, 0, br],
		],
	},
	counters: {
		cut: {
			...draft6.counters["cut"],
			o: {
				slot: (
					[
						[S, LOW[0], bl],
						[S, HIGH[1], tl],
						[I, HIGH[1], tr],
						[I, LOW[0], br],
					] as const
				).map(([x, y, cut]) => [x, y, cut === CUT ? ECHO : NIP]),
			},
		},
	},
})

const change = (letter: string, vertices: readonly Vertex[]): Draft => ({
	...draft6,
	outlines: { ...draft6.outlines, [letter]: vertices },
})

/** An arm with a long cut, on a stem that ends at `to`. */
const r = (to: number): Vertex[] => [
	[to - 320, 0],
	[to - 320, HIGH[1]],
	[L, HIGH[1]],
	[L, X],
	[to, X],
	[to, 764],
	[to + 66, 764, 0],
	[to + 166, X, 0],
	[R, X, CUT],
	[R, HIGH[0] - 72],
	[to, HIGH[0] - 72, ECHO],
	[to, 0],
]

/** Slots that stop `spine` short of the far side. */
const s = (spine: number): Vertex[] => [
	[60, 0],
	[R, 0],
	[R, HIGH[0], CUT],
	[L + spine, HIGH[0]],
	[L + spine, HIGH[1]],
	[940, HIGH[1]],
	[940, X],
	[L, X],
	[L, LOW[1], CUT],
	[R - spine, LOW[1]],
	[R - spine, LOW[0]],
	[60, LOW[0]],
]

/** `roof` is the thickness of the top, `middle` where the short leg ends. */
const m = (roof: number, middle: number, slot: number): Vertex[] => {
	const leg = (R - L - 2 * slot) / 3
	return [
		[L, 0],
		[L, X],
		[R, X, CUT],
		[R, 0],
		[R - leg, 0],
		[R - leg, X - roof],
		[R - leg - slot, X - roof],
		[R - leg - slot, middle],
		[L + leg + slot, middle],
		[L + leg + slot, X - roof],
		[L + leg, X - roof],
		[L + leg, 0],
	]
}

/** The diagonal gets thinner as `reach`, the top of its lower wedge, rises. */
const z = (reach: number): Vertex[] => {
	const x = R - reach + 242
	return [
		[L, X],
		[R, X],
		[R, reach, 0],
		[x, 242, 0],
		[x, LOW[0], 0],
		[R, LOW[0]],
		[R, 0],
		[L, 0],
		[L, X - reach, 0],
		[1000 - x, 622, 0],
		[1000 - x, HIGH[1], 0],
		[L, HIGH[1]],
	]
}

const g = (waist: readonly Vertex[]): Vertex[] => [
	[L, X],
	[584, X, 0],
	[760, 1040],
	[R, 1040],
	[R, 54, CUT],
	[380, 54],
	[380, -50],
	[R, -50],
	[R, -280],
	...waist,
]

const NOTCHED: readonly Vertex[] = [
	[L, -280],
	[L, 12, 0],
	[116, 98, 0],
	[116, 134, 0],
	[L, 220, 0],
]
export const STRAIGHT: readonly Vertex[] = [[L, -280]]

/** Alternatives for the letters whose weight or corners stand out. */
export const options = {
	o: {
		"Four cuts (draft 6)": draft6,
		"Two cuts, at the top": o(CUT, CUT, NIP, NIP),
		"Two cuts, on the left": o(CUT, NIP, NIP, CUT),
		"No cuts": o(NIP, NIP, NIP, NIP),
	},
	r: {
		"Square arm (draft 6)": draft6,
		"Arm with a cut, like n": change("r", r(560)),
	},
	g: {
		"Notched waist (draft 6)": draft6,
		"Straight side": change("g", g(STRAIGHT)),
	},
	s: {
		"Spine 270 (draft 6)": draft6,
		"Spine 330": change("s", s(330)),
		"Spine 360": change("s", s(360)),
		"Spine 390": change("s", s(390)),
	},
	m: {
		"Roof 264, middle 224 (draft 6)": draft6,
		"Roof 300, middle 160": change("m", m(300, 160, SLOT)),
		"Roof 328, middle 224, slots 90": change("m", m(328, 224, 90)),
	},
	z: {
		"Reach 640 (draft 6)": draft6,
		"Reach 680": change("z", z(680)),
		"Reach 720": change("z", z(720)),
	},
} satisfies Record<string, Record<string, Draft>>

/** Narrows the crossed stems of `f` and `t` from 320 to 300. */
const narrow = (letter: "f" | "t"): Vertex[] =>
	draft6.outlines[letter]!.map(([x, ...rest]) => [
		x === 280 ? 290 : x === 600 ? 590 : x,
		...rest,
	])

/** Draft 6 with its weight evened out. */
export const drawDraft7 = (waist: readonly Vertex[] = NOTCHED): Draft => ({
	...draft6,
	outlines: {
		...draft6.outlines,
		f: narrow("f"),
		g: g(waist),
		m: m(300, 160, SLOT),
		s: s(360),
		t: narrow("t"),
		z: z(680),
	},
})
export const draft7 = drawDraft7()
