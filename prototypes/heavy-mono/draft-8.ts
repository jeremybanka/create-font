import { draft7 } from "./draft-7.ts"
import type { Counter, Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const ASC = 1152
const DESC = -280
const NIP = 30
/** Long cut on the outer corners of a letter, and the cut inside across. */
const OUTER = 320
const ECHO = 90
/** Long cut on corners partway up a letter. */
const MIDDLE = 160
const LOW = [224, 328] as const
const HIGH = [536, 640] as const
const SLOT = 104
const S = 390
const I = 610
const NOTCH = 764
const ROOF = 584

/** What the shoulder of `n` does where it meets the stem that ends at `x`. */
export const joins = {
	diagonal: (x: number): Vertex[] => [
		[x, NOTCH],
		[x + 66, NOTCH, 0],
		[x + 166, X, 0],
	],
	square: (x: number): Vertex[] => [
		[x, NOTCH],
		[x + SLOT, NOTCH],
		[x + SLOT, X],
	],
	none: (): Vertex[] => [],
} satisfies Record<string, (x: number) => Vertex[]>

const K_STEM = 330
const K_ARMS = K_STEM + SLOT

/** Right halves for `k`, from top left to bottom left. */
export const arms = {
	"Notch of 250": [
		[K_ARMS, X],
		[R, X],
		[R, 700, 0],
		[720, 450, 0],
		[720, 414, 0],
		[R, 164, 0],
		[R, 0],
		[K_ARMS, 0],
	],
	"Notch of 250, middle corners cut": [
		[K_ARMS, X, MIDDLE],
		[R, X],
		[R, 700, 0],
		[720, 450, 0],
		[720, 414, 0],
		[R, 164, 0],
		[R, 0],
		[K_ARMS, 0, MIDDLE],
	],
	"Diagonal arms": [
		[K_ARMS, 600, 0],
		[698, X, 0],
		[R, X],
		[R, 702, 0],
		[720, 452, 0],
		[720, 412, 0],
		[R, 162, 0],
		[R, 0],
		[698, 0, 0],
		[K_ARMS, 264, 0],
	],
} satisfies Record<string, readonly Vertex[]>

const half = (vertices: readonly Vertex[], drop = false): Vertex[] =>
	vertices.map(([x, y, cut]) => {
		const to = [1000 - x, drop && y === ASC ? DESC : X - y] as const
		return cut === undefined ? to : [...to, cut]
	})
const mirror = (vertices: readonly Vertex[]): Vertex[] =>
	vertices.map(([x, y, cut]) =>
		cut === undefined ? [1000 - x, y] : [1000 - x, y, cut],
	)

/** Long cuts at the top or bottom of a letter are outer ones. */
const recut = (letter: string, vertices: readonly Vertex[]): Vertex[] =>
	vertices.map(([x, y, cut]) => {
		if (cut === undefined || cut === 0) return [x, y, ...cuts(cut)]
		if (cut === NIP) return [x, y]
		if (cut === 60) return [x, y, "gy".includes(letter) ? NIP : ECHO]
		return [x, y, [0, X, DESC].includes(y) ? OUTER : MIDDLE]
	})
const shift = (vertices: readonly Vertex[], from: number, to: number) =>
	vertices.map(([x, y, cut]): Vertex => [x === from ? to : x, y, ...cuts(cut)])
const cuts = (cut: number | undefined): [] | [number] =>
	cut === undefined ? [] : [cut]

export function drawDraft8(
	join: (x: number) => Vertex[],
	arm: readonly Vertex[],
): Draft {
	const stem = (top: number): Vertex[] => {
		const notch = join(S)
		if (notch.length > 0) return [[L, 0], [L, top], [S, top], ...notch]
		return top === X
			? [
					[L, 0],
					[L, X],
				]
			: [
					[L, 0],
					[L, top],
					[S, top],
					[S, X],
				]
	}
	const arch = (top: number): Vertex[] => [
		...stem(top),
		[R, X],
		[R, 0],
		[I, 0],
		[I, ROOF],
		[S, ROOF],
		[S, 0],
	]
	const b: Vertex[] = [...stem(ASC), [R, X], [R, 0]]
	const kept = Object.entries(draft7.outlines).map(
		([letter, vertices]) => [letter, recut(letter, vertices)] as const,
	)
	const opening: Counter = {
		slot: [
			[S, LOW[0]],
			[S, HIGH[1]],
			[I, HIGH[1]],
			[I, LOW[0]],
		],
	}
	const { a, e, g } = draft7.counters["cut"]!
	const inside = (letter: string, counter: Counter): Counter =>
		"slot" in counter ? { slot: recut(letter, counter.slot) } : counter
	return {
		...draft7,
		outlines: {
			...Object.fromEntries(kept),
			// slots stop short of an outer cut, so the stroke around it stays thick
			a: shift(recut("a", draft7.outlines["a"]!), 700, 640),
			b,
			c: [
				[940, 0],
				[L, 0, OUTER],
				[L, X, OUTER],
				[940, X],
				[940, X - 290],
				[420, X - 290, ECHO],
				[420, 290, ECHO],
				[940, 290],
			],
			d: mirror(b),
			e: shift(recut("e", draft7.outlines["e"]!), 300, 360),
			f: draft7.outlines["f"]!.flatMap(([x, y, cut]): Vertex[] => {
				// the cut runs down to the crossbar, which is as far as it can go
				if (x === 290 && y === X) return []
				if (x === 290 && y === ASC)
					return [
						[290, X, 0],
						[578, ASC, 0],
					]
				return [[x, y, ...cuts(cut)]]
			}),
			h: arch(ASC),
			k: [
				[L, 0],
				[L, ASC],
				[K_STEM, ASC],
				[K_STEM, HIGH[0]],
				[K_ARMS, HIGH[0]],
				...arm,
				[K_ARMS, LOW[1]],
				[K_STEM, LOW[1]],
				[K_STEM, 0],
			],
			m: draft7.outlines["m"]!.map(([x, y]) => [x, y]),
			n: arch(X),
			p: half(mirror(b), true),
			q: half(b, true),
			r: [
				[280, 0],
				[280, HIGH[1]],
				[L, HIGH[1]],
				[L, X],
				...(join(600).length > 0 ? [[600, X] as const, ...join(600)] : []),
				[R, X],
				[R, HIGH[0]],
				[600, HIGH[0]],
				[600, 0],
			],
		},
		counters: {
			cut: {
				a: inside("a", a!),
				b: opening,
				d: opening,
				e: inside("e", e!),
				g: inside("g", g!),
				// smaller than other openings, to make up for the four big cuts
				o: {
					slot: [
						[408, 244, 72],
						[408, 620, 72],
						[592, 620, 72],
						[592, 244, 72],
					],
				},
				p: opening,
				q: opening,
			},
		},
	}
}

export const draft8 = drawDraft8(joins.diagonal, arms["Diagonal arms"])
