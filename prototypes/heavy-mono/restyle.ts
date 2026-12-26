import type { Counter, Draft, Vertex } from "./geometry.ts"

export interface Style {
	/** Small cut on every square corner. Drafts are drawn at 30. */
	readonly nip?: number
	/** Long cut. Drafts are drawn at 240, and `v` and `w` a third deeper. */
	readonly cut?: number
	/** Cut inside an opening, across from a long one. Drawn at 60. */
	readonly echo?: number
	/** Width of the opening in two-stem letters. Drawn at 220. */
	readonly opening?: number
	/** Width of every narrow slot. Drawn at 104. */
	readonly slot?: number
}

/** Moves the edges and corners a draft shares, to compare whole alphabets. */
export function restyle(
	draft: Draft,
	{ nip = 30, cut = 240, echo = 60, opening = 220, slot = 104 }: Style,
): Draft {
	const grow = (slot - 104) / 2
	const spread = (opening - 220) / 2
	const xs = new Map([
		[390, 390 - spread],
		[610, 610 + spread],
		...[274, 330, 622].map((x) => [x, x - grow] as const),
		...[378, 434, 726].map((x) => [x, x + grow] as const),
	])
	const ys = new Map([
		...[224, 536].map((y) => [y, y - grow] as const),
		...[328, 640].map((y) => [y, y + grow] as const),
		[-50, -50 - grow],
		[54, 54 + grow],
		[968, 968 + 2 * grow],
	])
	const cuts = new Map([
		[30, nip],
		[60, echo],
		[240, cut],
		[320, Math.round((cut * 4) / 3)],
	])
	const move = (vertices: readonly Vertex[]): Vertex[] =>
		vertices.map(([x, y, size]) => {
			const to = [xs.get(x) ?? x, ys.get(y) ?? y] as const
			return size === undefined ? to : [...to, cuts.get(size) ?? size]
		})
	const each = <T, U>(record: Readonly<Record<string, T>>, map: (t: T) => U) =>
		Object.fromEntries(
			Object.entries(record).map(([letter, value]) => [letter, map(value)]),
		)
	return {
		nip,
		outlines: each(draft.outlines, move),
		dots: each(draft.dots ?? {}, move),
		counters: {
			cut: each(draft.counters["cut"] ?? {}, (counter): Counter =>
				"slot" in counter ? { slot: move(counter.slot) } : counter,
			),
		},
	}
}
