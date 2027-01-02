import { draft13 } from "./draft-13.ts"
import type { Draft, Vertex } from "./geometry.ts"

const X = 864
const LOW = [224, 328] as const
const HIGH = [536, 640] as const
const MIDDLE = 160
const CORNER = 280

export interface Bowls {
	/** Sidebearing of `a` and `e`. */
	readonly side: number
	/** Width of their closed counters. */
	readonly counter: number
}

export const bowls = {
	"Sides 50, counters 330": { side: 50, counter: 330 },
	"Sides 60, counters 280": { side: 60, counter: 280 },
	"Sides 70, counters 230": { side: 70, counter: 230 },
} as const satisfies Record<string, Bowls>

export const drawDraft14 = ({ side, counter }: Bowls): Draft => {
	const [left, right] = [side, 1000 - side]
	const [start, end] = [500 - counter / 2, 500 + counter / 2]
	const slot = ([bottom, top]: readonly [number, number]): Vertex[] => [
		[start, bottom],
		[start, top],
		[end, top],
		[end, bottom],
	]
	return {
		...draft13,
		outlines: {
			...draft13.outlines,
			a: [
				[right, 0],
				[end, 0],
				[end, 100],
				[end - 66, 100, 0],
				[end - 166, 0, 0],
				[left, 0],
				[left, HIGH[0], MIDDLE],
				[end - 50, HIGH[0]],
				[end - 50, HIGH[1]],
				[left + 30, HIGH[1]],
				[left + 30, X],
				[right, X, CORNER],
			],
			e: [
				[left, X],
				[right, X],
				[right, LOW[1], MIDDLE],
				[start + 50, LOW[1]],
				[start + 50, LOW[0]],
				[right - 30, LOW[0]],
				[right - 30, 0],
				[left, 0, CORNER],
			],
		},
		counters: {
			...draft13.counters,
			cut: {
				...draft13.counters["cut"],
				a: { slot: slot(LOW) },
				e: { slot: slot(HIGH) },
			},
		},
	}
}

export const draft14 = drawDraft14(bowls["Sides 60, counters 280"])
