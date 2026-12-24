/** `[x, y]` gets an automatic nip; `[x, y, cut]` gets an explicit chamfer. */
export type Vertex = readonly [x: number, y: number, cut?: number]
export type Point = readonly [x: number, y: number]
/** Center and radius of a punched hole. */
export type Hole = readonly [cx: number, cy: number, radius: number]
export type Counter =
	| { readonly hole: Hole }
	| { readonly slot: readonly Vertex[] }

/** Separate shapes, and the counters inside them. */
export interface Mark {
	readonly parts: readonly (readonly Vertex[])[]
	readonly holes?: readonly (readonly Vertex[])[]
	/** Shapes inside the counters. */
	readonly islands?: readonly (readonly Vertex[])[]
}

export interface Draft {
	/** Cut on terminals and other near-square corners without their own. */
	readonly nip: number
	readonly outlines: Readonly<Record<string, readonly Vertex[]>>
	/** Second, separate shapes, by letter. */
	readonly dots?: Readonly<Record<string, readonly Vertex[]>>
	/** Characters with several parts or counters. */
	readonly marks?: Readonly<Record<string, Mark>>
	/** Named sets of closed counters, by letter. */
	readonly counters: Readonly<Record<string, Readonly<Record<string, Counter>>>>
}

export interface CurveNode {
	readonly at: Point
	readonly incoming: Point
	readonly outgoing: Point
}

export type Contour =
	| { readonly kind: "polygon"; readonly points: readonly Point[] }
	| { readonly kind: "curve"; readonly nodes: readonly CurveNode[] }

const SQUARE_ENOUGH = 118
const CIRCLE = 0.5523

function chamfer(vertices: readonly Vertex[], nip: number): Point[] {
	return vertices.flatMap(([x, y, cut], index) => {
		const before = vertices.at(index - 1)!
		const after = vertices[(index + 1) % vertices.length]!
		const a = [before[0] - x, before[1] - y] as const
		const b = [after[0] - x, after[1] - y] as const
		const la = Math.hypot(...a)
		const lb = Math.hypot(...b)
		const angle =
			(Math.acos((a[0] * b[0] + a[1] * b[1]) / (la * lb)) * 180) / Math.PI
		const c = cut ?? (angle <= SQUARE_ENOUGH ? nip : 0)
		if (c === 0) return [[x, y]]
		return [
			[Math.round(x + (a[0] / la) * c), Math.round(y + (a[1] / la) * c)],
			[Math.round(x + (b[0] / lb) * c), Math.round(y + (b[1] / lb) * c)],
		]
	})
}

function wind(points: Point[], direction: "clockwise" | "counter"): Point[] {
	const area = points.reduce((sum, [x, y], index) => {
		const [nx, ny] = points[(index + 1) % points.length]!
		return sum + x * ny - nx * y
	}, 0)
	return area < 0 === (direction === "clockwise") ? points : points.reverse()
}

function punch([cx, cy, r]: Hole): Contour {
	const h = Math.round(r * CIRCLE)
	return {
		kind: "curve",
		nodes: [
			{ at: [cx + r, cy], incoming: [0, -h], outgoing: [0, h] },
			{ at: [cx, cy + r], incoming: [h, 0], outgoing: [-h, 0] },
			{ at: [cx - r, cy], incoming: [0, h], outgoing: [0, -h] },
			{ at: [cx, cy - r], incoming: [-h, 0], outgoing: [h, 0] },
		],
	}
}

/** Outsides run clockwise and counters counter-clockwise. */
export function contours(
	draft: Draft,
	letter: string,
	counters: string,
): Contour[] {
	const points = (vertices: readonly Vertex[]) => chamfer(vertices, draft.nip)
	const mark = draft.marks?.[letter]
	if (mark !== undefined) {
		const polygon = (
			vertices: readonly Vertex[],
			direction: "clockwise" | "counter",
		): Contour => ({
			kind: "polygon",
			points: wind(points(vertices), direction),
		})
		return [
			...mark.parts.map((part) => polygon(part, "clockwise")),
			...(mark.holes ?? []).map((hole) => polygon(hole, "counter")),
			...(mark.islands ?? []).map((part) => polygon(part, "clockwise")),
		]
	}
	const outline = draft.outlines[letter]
	if (outline === undefined) throw new Error(`No drawing for "${letter}"`)
	const outside: Contour = {
		kind: "polygon",
		points: wind(points(outline), "clockwise"),
	}
	const dot = draft.dots?.[letter]
	if (dot !== undefined) {
		const points = wind(chamfer(dot, draft.nip), "clockwise")
		return [outside, { kind: "polygon", points }]
	}
	const counter = draft.counters[counters]?.[letter]
	if (counter === undefined) return [outside]
	if ("hole" in counter) return [outside, punch(counter.hole)]
	return [
		outside,
		{
			kind: "polygon",
			points: wind(points(counter.slot), "counter"),
		},
	]
}
