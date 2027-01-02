import { drawDraft16 } from "./draft-16.ts"
import type { Counter, Draft, Vertex } from "./geometry.ts"

/** Everything below `FLOOR` and above `CEILING` is solid. */
const FLOOR = 350
const CEILING = 514

const base = drawDraft16({ arm: FLOOR, floor: FLOOR })

/** Heights that move, by letter: `[from, to]`. */
type Moves = Readonly<Record<string, readonly (readonly [number, number])[]>>

const open: Moves = {
	h: [[584, CEILING]],
	m: [[524, CEILING]],
	n: [[584, CEILING]],
	u: [[280, FLOOR]],
	w: [[320, FLOOR]],
	y: [[304, FLOOR]],
}
const bars: Moves = {
	f: [[544, CEILING]],
	i: [
		[544, CEILING],
		[320, FLOOR],
	],
	j: [
		[544, CEILING],
		[40, 70],
	],
	l: [
		[832, 802],
		[320, FLOOR],
	],
	r: [[544, CEILING]],
	t: [
		[544, CEILING],
		[320, FLOOR],
	],
}
/** Bottom and top of the closed counters. */
const halfway = [287, 577] as const
const full = [FLOOR, CEILING] as const

export interface Stage {
	readonly moves: Moves
	readonly closed?: readonly [bottom: number, top: number]
}

export const stages = {
	"1: c and v": { moves: {} },
	"2: and h m n u w y": { moves: open },
	"3: and closed counters, halfway": { moves: open, closed: halfway },
	"4: and closed counters, all the way": { moves: open, closed: full },
	"5: and serifs, crossbars and feet": {
		moves: { ...open, ...bars },
		closed: full,
	},
} as const satisfies Record<string, Stage>

export const drawDraft17 = ({ moves, closed }: Stage): Draft => ({
	...base,
	outlines: Object.fromEntries(
		Object.entries(base.outlines).map(([letter, vertices]) => [
			letter,
			vertices.map(([x, y, cut]): Vertex => {
				const to = moves[letter]?.find(([from]) => from === y)?.[1] ?? y
				return cut === undefined ? [x, to] : [x, to, cut]
			}),
		]),
	),
	counters: {
		...base.counters,
		cut: Object.fromEntries(
			Object.entries(base.counters["cut"]!).map(([letter, counter]) => [
				letter,
				closed !== undefined && "slot" in counter && "bdgopq".includes(letter)
					? ({
							slot: counter.slot.map(([x, y, cut]): Vertex => {
								const to = y === 640 ? closed[1] : Math.max(y, closed[0])
								return cut === undefined ? [x, to] : [x, to, cut]
							}),
						} satisfies Counter)
					: counter,
			]),
		),
	},
})

export const draft17 = drawDraft17(stages["1: c and v"])
/** Draft 17 with every letter that can be on the two lines. */
export const draft17a = drawDraft17(stages["5: and serifs, crossbars and feet"])
