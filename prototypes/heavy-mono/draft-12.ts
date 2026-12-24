import { draft11 } from "./draft-11.ts"
import type { Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const TOP = 1152
const BOTTOM = -280
const SERIF = 320
const FOOT = 320

/** Horizontal width of a 45° stroke as thick as the 360 stems. */
const BAND = 510

export interface Tail {
	/** Flat under the end of the tail; the rest of `BAND` is its side. */
	readonly flat: number
	/** Cuts the end square to the stroke instead of upright. */
	readonly square?: boolean
	/** Left end of the tail of `j`. */
	readonly end: number
	/** Whether `t` gets the tail too. */
	readonly t?: boolean
}

export const tails = {
	"Even, still flat": undefined,
	"Leg of x": { flat: 250, end: 200 },
	"Leg of x, on t too": { flat: 250, end: 200, t: true },
	"Longer diagonal": { flat: 160, end: 200 },
	"Square-cut end": { flat: 255, end: 200, square: true },
} as const satisfies Record<string, Tail | undefined>

/** The bottom of a stem, from its right side to its left. */
const bottom = (
	left: number,
	right: number,
	end: number,
	tail: Tail | undefined,
): Vertex[] => {
	if (tail === undefined) {
		const outer = 240
		return [
			[right, FOOT, left + outer + BAND - right - FOOT],
			[end, FOOT],
			[end, 0],
			[left, 0, outer],
		]
	}
	const start = end - tail.flat
	const side = BAND - tail.flat
	return [
		[right, end + side - right, 0],
		[end, side, tail.square ? undefined : 0],
		...(tail.square ? [] : [[end, 0] as Vertex]),
		[start, 0, tail.square ? undefined : 0],
		[left, start - left, 0],
	].map(([x, y, cut]) =>
		cut === undefined ? [x!, y!] : [x!, y!, cut],
	) as Vertex[]
}

export const drawDraft12 = (tail: Tail | undefined): Draft => {
	const flag = (top: number): Vertex[] => [
		[L, top],
		[680, top],
		...bottom(320, 680, R, tail),
		[320, top - SERIF],
		[L, top - SERIF],
	]
	// the tail of `j` is that of `i` in a mirror, on the descender
	const mirrored = bottom(90, 450, 1000 - (tail?.end ?? 130), tail).map(
		([x, y, cut]): Vertex =>
			cut === undefined ? [1000 - x, y + BOTTOM] : [1000 - x, y + BOTTOM, cut],
	)
	return {
		...draft11,
		outlines: {
			...draft11.outlines,
			i: flag(X),
			l: flag(TOP),
			j: [
				[130, X],
				[910, X],
				...mirrored.toReversed(),
				[550, X - SERIF],
				[130, X - SERIF],
			],
			t: [
				[260, X - SERIF],
				[L, X - SERIF],
				[L, X],
				[260, X],
				[260, 1040],
				[620, 1040],
				[620, X],
				[R, X],
				[R, X - SERIF],
				...(tail?.t
					? ([
							[730, X - SERIF, 0],
							[730, 500, 0],
							...bottom(260, 620, R, tail).slice(1),
						] as Vertex[])
					: ([
							[620, X - SERIF],
							...bottom(260, 620, R, undefined),
						] as Vertex[])),
			],
		},
	}
}

export const draft12 = drawDraft12(tails["Leg of x"])
