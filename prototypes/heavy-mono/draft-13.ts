import { drawDraft12, tails } from "./draft-12.ts"
import type { Draft, Vertex } from "./geometry.ts"

const flat = drawDraft12(tails["Even, still flat"])

/** How far each part of a letter moves: `[x, shift]`, even in between. */
type Shifts = readonly (readonly [x: number, shift: number])[]

const move = (shifts: Shifts, x: number): number => {
	const next = shifts.findIndex(([at]) => at >= x)
	if (next === 0) return x + shifts[0]![1]
	if (next === -1) return x + shifts.at(-1)![1]
	const [[x0, s0], [x1, s1]] = [shifts[next - 1]!, shifts[next]!]
	return Math.round(x + s0 + ((x - x0) / (x1 - x0)) * (s1 - s0))
}

const mirror = (shifts: Shifts): Shifts =>
	shifts.map(([x, shift]) => [1000 - x, -shift] as const).toReversed()

/**
 * Moves flat sides `inset` further into the cell. Letters whose sides are open
 * already stay as wide as they were. The openings give up more than the stems,
 * and the shifts are constant along every diagonal, which keeps it at 45°.
 */
const spacing = (inset: number): Record<string, Shifts> => {
	const part = (share: number) => Math.round(inset * share)
	const stem = part(0.6)
	const joined: Shifts = [
		[30, inset],
		[390, stem],
		[556, stem],
		[610, -stem],
		[970, -inset],
	]
	// slots already let some light into these
	const slotted: Shifts = [
		[390, part(0.25)],
		[534, -part(0.25)],
	]
	return {
		a: slotted,
		e: slotted,
		s: slotted,
		b: joined,
		h: joined,
		n: joined,
		p: joined,
		d: mirror(joined),
		q: mirror(joined),
		u: mirror(joined),
		y: mirror(joined),
		g: [
			[30, part(0.7)],
			[116, part(0.7)],
			[390, part(0.35)],
			[584, -part(0.1)],
			[760, -part(0.1)],
			[970, -part(0.45)],
		],
		j: [[30, -part(0.7)]],
		k: [
			[594, inset],
			[720, 0],
		],
		m: [
			[30, part(0.7)],
			[274, part(0.4)],
			[378, part(0.1)],
			[482, part(0.1)],
			[518, -part(0.1)],
			[622, -part(0.1)],
			[726, -part(0.4)],
			[970, -part(0.7)],
		],
		t: [
			[620, 0],
			[970, -part(0.45)],
		],
		v: [
			[30, inset],
			[390, stem],
			[610, 0],
		],
		w: [
			[30, part(0.7)],
			[274, part(0.45)],
			[378, part(0.2)],
			[726, 0],
		],
	}
}

export const drawDraft13 = (inset: number): Draft => {
	const letters = spacing(inset)
	const fit = (letter: string, vertices: readonly Vertex[]): Vertex[] => {
		const shifts = letters[letter]
		return vertices.map(([x, y, cut]): Vertex => {
			const to = shifts === undefined ? x : move(shifts, x)
			return cut === undefined ? [to, y] : [to, y, cut]
		})
	}
	const each = <T>(
		record: Readonly<Record<string, T>>,
		change: (letter: string, value: T) => T,
	): Record<string, T> =>
		Object.fromEntries(
			Object.entries(record).map(([letter, value]) => [
				letter,
				change(letter, value),
			]),
		)
	return {
		...flat,
		outlines: each(flat.outlines, fit),
		counters: {
			...flat.counters,
			cut: each(flat.counters["cut"]!, (letter, counter) =>
				"slot" in counter ? { slot: fit(letter, counter.slot) } : counter,
			),
		},
		...(flat.dots && { dots: each(flat.dots, fit) }),
	}
}

export const insets = {
	"No inset: draft 12, flat": 0,
	"Inset 20": 20,
	"Inset 35": 35,
	"Inset 50": 50,
} as const

export const draft13 = drawDraft13(insets["Inset 50"])
