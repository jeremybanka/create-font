/**
 * Draws the lighter weights of a black drawing by moving its edges.
 *
 * Each edge moves along its own normal, so none of them turns between the
 * weights. The two sides of a stroke move toward each other until it is as thick as
 * the weight asks for. The outer sides of a glyph stay about where they are, and
 * the counters open up.
 */
import { corner, cuts, type Point, type Vertex } from "../geometry.ts"
import type { Drawing } from "./shapes.ts"

export type Lines = Readonly<Record<number, number>>
export interface Light {
	/** Widths of vertical and horizontal strokes. */
	readonly stem: number
	readonly bar: number
	readonly nip: number
	/** How far the outer edges move in: left, right, bottom and top. */
	readonly sides: readonly [number, number, number, number]
	/** Vertical and horizontal edges, by where they are in black, and where they go. */
	readonly x?: Lines
	readonly y?: Lines
	/** Strokes thicker than this in black are shapes, and stay. */
	readonly solid?: number
	/** Parts that are dots, which keep about their size and open up. */
	readonly dots?: readonly number[]
	/** The width and height that dots lose, and the thickness around their hole. */
	readonly dot: number
	readonly wall: number
	/** How much of a short edge between diagonals is left. */
	readonly keep?: number
}

interface Edge {
	readonly from: Point
	readonly length: number
	/** Points into the ink. */
	readonly normal: Point
	readonly along: Point
	readonly contour: number
}
interface Node {
	readonly at: Point
	/** Whether the corner has an automatic nip, and so two points. */
	readonly nip: boolean
}

/** How far a diagonal may miss the other side of its stroke, as in a chevron. */
const SLACK = 260
/** Shorter edges between diagonals, like the tip of a chevron, keep their length. */
const SHORT = 140

const area = (points: readonly Vertex[] | readonly Point[]) =>
	points.reduce((sum, [x, y], index) => {
		const [nx, ny] = points[(index + 1) % points.length]!
		return sum + x * ny - nx * y
	}, 0) / 2
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1]

/** Whether a ray from here meets the inside of a diagonal cut. */
function facesCut(
	at: Point,
	normal: Point,
	outlines: readonly (readonly Vertex[])[],
): boolean {
	return outlines.some((outline) =>
		outline.some((vertex, index) => {
			const cut = vertex[2] ?? 0
			const [a, b] =
				cut > 60
					? corner(outline, index, cut)
					: [vertex, outline[(index + 1) % outline.length]!]
			const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
			const length = Math.hypot(dx, dy)
			if (length < 60) return false
			const along: Point = [dx / length, dy / length]
			if (Math.abs(dot(along, normal)) > 0.05) return false
			const crossing = meet(at, normal, [a[0], a[1]], along)
			if (crossing === undefined) return false
			const distance = dot([crossing[0] - at[0], crossing[1] - at[1]], normal)
			const reach = dot([crossing[0] - a[0], crossing[1] - a[1]], along)
			return distance > 1 && distance < 560 && reach > 0 && reach < length
		}),
	)
}

/**
 * The corners of an outline, with a cut as two of them. An inner corner opposite an
 * outer cut has its nip as an edge, which grows as the counter opens up.
 */
function nodes(
	outline: readonly Vertex[],
	hole: boolean,
	outlines: readonly (readonly Vertex[])[],
	nip: number,
): Node[] {
	const automatic = cuts(outline, nip)
	const ink = area(outline) > 0 !== hole ? 1 : -1
	return outline.flatMap((vertex, index): Node[] => {
		const [x, y, cut] = vertex
		const pair = (size: number) =>
			corner(outline, index, size).map((at) => ({ at, nip: false }))
		if (cut === 0) return [{ at: [x, y], nip: false }]
		if (cut !== undefined) return pair(cut)
		if (automatic[index] === 0) return [{ at: [x, y], nip: false }]
		const [a, b] = corner(outline, index, nip)
		const length = Math.hypot(b[0] - a[0], b[1] - a[1])
		const normal: Point = [
			(-(b[1] - a[1]) / length) * ink,
			((b[0] - a[0]) / length) * ink,
		]
		const inner = dot([x - a[0], y - a[1]], normal) > 0
		return inner &&
			facesCut([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], normal, outlines)
			? pair(nip)
			: [{ at: [x, y], nip: true }]
	})
}

/** Solves a small least squares problem from its weighted equations. */
function solve(
	size: number,
	rows: readonly (readonly [
		terms: readonly (readonly [number, number])[],
		value: number,
		weight: number,
	])[],
): number[] {
	const matrix = Array.from({ length: size }, () =>
		Array.from({ length: size + 1 }, () => 0),
	)
	for (const [terms, value, weight] of rows) {
		for (const [i, a] of terms) {
			for (const [j, b] of terms) matrix[i]![j]! += weight * a * b
			matrix[i]![size]! += weight * a * value
		}
	}
	for (let i = 0; i < size; i++) {
		let pivot = i
		for (let j = i + 1; j < size; j++) {
			if (Math.abs(matrix[j]![i]!) > Math.abs(matrix[pivot]![i]!)) pivot = j
		}
		;[matrix[i], matrix[pivot]] = [matrix[pivot]!, matrix[i]!]
		for (let j = 0; j < size; j++) {
			if (j === i) continue
			const factor = matrix[j]![i]! / matrix[i]![i]!
			if (factor === 0) continue
			for (let k = i; k <= size; k++) matrix[j]![k]! -= factor * matrix[i]![k]!
		}
	}
	return matrix.map((row, i) => row[size]! / row[i]!)
}

/** Where two lines meet, if they aren't parallel. */
function meet(p: Point, a: Point, q: Point, b: Point): Point | undefined {
	const cross = a[0] * b[1] - a[1] * b[0]
	if (Math.abs(cross) < 0.02) return undefined
	const t = ((q[0] - p[0]) * b[1] - (q[1] - p[1]) * b[0]) / cross
	return [p[0] + a[0] * t, p[1] + a[1] * t]
}

/** The points of every outline of a drawing, in the order of its parts and holes. */
export function lighten(drawing: Drawing, light: Light): Point[][] {
	const { parts = [], holes = [], islands = [] } = drawing
	const outlines = [...parts, ...holes, ...islands]
	const isHole = (contour: number) =>
		contour >= parts.length && contour < parts.length + holes.length
	const shapes = outlines.map((outline, contour) =>
		nodes(outline, isHole(contour), parts, drawing.nip ?? 30),
	)
	const dots = new Set(light.dots)

	const edges: Edge[] = []
	const starts: number[] = []
	for (const [contour, shape] of shapes.entries()) {
		starts.push(edges.length)
		const ink = area(shape.map(({ at }) => at)) > 0 !== isHole(contour) ? 1 : -1
		for (const [index, { at }] of shape.entries()) {
			const to = shape[(index + 1) % shape.length]!.at
			const length = Math.hypot(to[0] - at[0], to[1] - at[1])
			const along: Point =
				length === 0
					? [0, 0]
					: [(to[0] - at[0]) / length, (to[1] - at[1]) / length]
			edges.push({
				from: at,
				length,
				along,
				normal: [-along[1] * ink, along[0] * ink],
				contour,
			})
		}
	}

	const rows: [[number, number][], number, number][] = []
	const all = shapes.flatMap((shape, contour) =>
		isHole(contour) ? [] : shape.map(({ at }) => at),
	)
	const [left, right, bottom, top] = light.sides
	for (const [index, edge] of edges.entries()) {
		const { from, along, normal, length, contour } = edge
		if (length === 0) {
			rows.push([[[index, 1]], 0, 1])
			continue
		}
		const [nx, ny] = normal
		const upright = Math.abs(nx) > 0.999
		const level = Math.abs(ny) > 0.999
		const pinned = upright
			? light.x?.[from[0]]
			: level
				? light.y?.[from[1]]
				: undefined
		if (pinned !== undefined) {
			const offset = upright ? (pinned - from[0]) * nx : (pinned - from[1]) * ny
			rows.push([[[index, 1]], offset, 1e4])
			continue
		}
		// what joins the glyphs next to it stays there
		if (upright && (from[0] <= 0 || from[0] >= 1000)) {
			rows.push([[[index, 1]], 0, 1e4])
			continue
		}
		const outer = all.every(
			(point) => dot([point[0] - from[0], point[1] - from[1]], normal) > -1,
		)
		if (dots.has(contour)) {
			rows.push([[[index, 1]], light.dot / 2, 100])
			continue
		}
		const pull =
			Math.abs(nx) * (nx > 0 ? left : right) +
			Math.abs(ny) * (ny > 0 ? bottom : top)
		const across = new Map<number, [distance: number, times: number]>()
		const samples = [0.1, 0.3, 0.5, 0.7, 0.9]
		const diagonal = !upright && !level
		for (const slack of diagonal ? [0, SLACK] : [0]) {
			if (across.size > 0) break
			for (const sample of samples) {
				const at: Point = [
					from[0] + along[0] * length * sample,
					from[1] + along[1] * length * sample,
				]
				let hit: number | undefined
				let nearest = light.solid ?? (diagonal ? 480 : 440)
				for (const [other, end] of edges.entries()) {
					if (other === index || end.length === 0) continue
					if (
						end.contour !== contour &&
						!isHole(end.contour) &&
						!isHole(contour)
					) {
						continue
					}
					const facing = dot(normal, end.normal)
					if (facing > (slack === 0 ? -0.2 : -0.95)) continue
					const crossing = meet(at, normal, end.from, end.along)
					if (crossing === undefined) continue
					const distance = dot(
						[crossing[0] - at[0], crossing[1] - at[1]],
						normal,
					)
					const reach = dot(
						[crossing[0] - end.from[0], crossing[1] - end.from[1]],
						end.along,
					)
					if (reach < -slack || reach > end.length + slack) continue
					if (distance > 1 && distance < nearest) {
						nearest = distance
						hit = facing < -0.95 ? other : undefined
					}
				}
				if (hit === undefined) continue
				const [, times] = across.get(hit) ?? [0, 0]
				across.set(hit, [nearest, times + 1])
			}
		}
		// where a side of the ink has more than one other side, the near one counts
		const thin = Math.min(...[...across.values()].map(([distance]) => distance))
		for (const [other, [distance]] of across) {
			if (distance > thin * 1.7) across.delete(other)
		}
		const stroke = light.stem * nx * nx + light.bar * ny * ny
		for (const [other, [distance, times]] of across) {
			rows.push([
				[
					[index, 1],
					[other, 1],
				],
				Math.max(0, distance - stroke),
				(times / samples.length) * 10 * Math.min(1, length / 100),
			])
		}
		const free = across.size === 0
		rows.push([[[index, 1]], outer ? pull : 0, outer ? 0.5 : free ? 0.3 : 0.01])
		// a short edge keeps some of its length as the ones next to it move
		const count = shapes[contour]!.length
		const start = starts[contour]!
		const next = (step: number) => {
			let at = index
			do at = start + ((at - start + step + count) % count)
			while (edges[at]!.length === 0)
			return at
		}
		const [last, first] = [next(-1), next(1)]
		const slants = [last, first].map((at) => dot(edges[at]!.along, along))
		if (
			free &&
			length < SHORT &&
			slants.some((slant) => Math.abs(slant) > 0.2) &&
			slants.every((slant) => Math.abs(slant) < 0.99)
		) {
			const end = (at: number, sign: number): [number, number][] => {
				const { normal: other } = edges[at]!
				const run = dot(other, along)
				return [
					[at, sign / run],
					[index, (-sign * dot(other, normal)) / run],
				]
			}
			rows.push([
				[...end(first, 1), ...end(last, -1)],
				length * (light.keep ?? 0.5) - length,
				2,
			])
		}
		// edges on one line stay on one line
		for (let other = 0; other < index; other++) {
			const same = edges[other]!
			if (same.length === 0 || dot(same.normal, normal) < 0.999) continue
			if (dots.has(same.contour)) continue
			const off = dot([same.from[0] - from[0], same.from[1] - from[1]], normal)
			if (Math.abs(off) > 1) continue
			rows.push([
				[
					[index, 1],
					[other, -1],
				],
				0,
				5,
			])
		}
	}
	const offsets = solve(edges.length, rows)

	return shapes.map((shape, contour) => {
		const own = shape.map((_, index) => {
			const at = starts[contour]! + index
			const { from, along, normal, length } = edges[at]!
			const by = offsets[at]!
			return {
				at: [from[0] + normal[0] * by, from[1] + normal[1] * by] as Point,
				along,
				length,
				gone: length === 0,
			}
		})
		const count = own.length
		let result: Point[] = []
		for (let again = 0; again < count; again++) {
			const near = (index: number, step: number) => {
				let at = index
				while (own[at]!.gone) at = (at + step + count) % count
				return own[at]!
			}
			result = own.map((_, index): Point => {
				const before = near((index - 1 + count) % count, -1)
				const after = near(index, 1)
				const crossing = meet(before.at, before.along, after.at, after.along)
				if (crossing !== undefined) return crossing
				// on a straight line, the corner moves with the edge after it
				const { at: original } = shape[index]!
				const slide = dot(
					[original[0] - after.at[0], original[1] - after.at[1]],
					after.along,
				)
				return [
					after.at[0] + after.along[0] * slide,
					after.at[1] + after.along[1] * slide,
				]
			})
			// an edge that shrank to nothing leaves its place to its neighbors
			let worst = -0.5
			let which: number | undefined
			for (const [index, edge] of own.entries()) {
				if (edge.gone) continue
				const [a, b] = [result[index]!, result[(index + 1) % count]!]
				const length = dot([b[0] - a[0], b[1] - a[1]], edge.along)
				if (length < worst) [worst, which] = [length, index]
			}
			if (which === undefined) break
			own[which]!.gone = true
			if (own.filter(({ gone }) => !gone).length < 3) {
				throw new Error(`Outline ${contour} has collapsed`)
			}
		}
		const points = result.map(([x, y]): Vertex => [x, y, 0])
		return points.flatMap(([x, y], index): Point[] => {
			if (!shape[index]!.nip) return [[Math.round(x), Math.round(y)]]
			const room = [points.at(index - 1)!, points[(index + 1) % count]!].map(
				([ox, oy]) => Math.hypot(ox - x, oy - y) / 2.2,
			)
			const nip = Math.min(light.nip, ...room)
			return corner(points, index, nip).map(([px, py]): Point => [
				Math.round(px),
				Math.round(py),
			])
		})
	})
}

/**
 * Points in the same place, one unit from each other. Font tools may drop repeated
 * points, and then the weights no longer have the same ones.
 */
export function apart(points: readonly Point[]): Point[] {
	const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]
	const count = points.length
	const first = points.findIndex(
		(point, index) => !same(point, points.at(index - 1)!),
	)
	if (first < 0) throw new Error("An outline is a single point")
	const result = [...points]
	const toward = ([x, y]: Point, [ox, oy]: Point, by: number): Point => {
		const length = Math.max(Math.abs(ox - x), Math.abs(oy - y))
		const step = Math.min(by, length / 2)
		return [
			Math.round(x + ((ox - x) / length) * step),
			Math.round(y + ((oy - y) / length) * step),
		]
	}
	for (let index = first; index < first + count;) {
		let run = 1
		while (
			run < count &&
			same(points[index % count]!, points[(index + run) % count]!)
		) {
			run++
		}
		const at = points[index % count]!
		const before = points[(index - 1 + count) % count]!
		const after = points[(index + run) % count]!
		for (let k = 0; run > 1 && k < run; k++) {
			const place =
				k - Math.floor(run / 2) + (run % 2 === 0 && k >= run / 2 ? 1 : 0)
			result[(index + k) % count] =
				place === 0
					? at
					: toward(at, place < 0 ? before : after, Math.abs(place))
		}
		index += run
	}
	// points that were almost in the same place may have met
	for (const [index, [x, y]] of result.entries()) {
		const before = result.at(index - 1)!
		if (!same([x, y], before)) continue
		const after = result[(index + 1) % count]!
		result[index] = (
			[
				[x + 1, y],
				[x, y + 1],
				[x - 1, y],
			] as const
		).find((point) => !same(point, before) && !same(point, after))!
	}
	return result
}

/** A box two units wide, which opens in the lighter weights. */
export function pinhole([x, y]: Point, like: readonly Vertex[]): Vertex[] {
	const middle = ([0, 1] as const).map((axis) => {
		const all = like.map((vertex) => vertex[axis])
		return (Math.min(...all) + Math.max(...all)) / 2
	})
	return like.map((vertex): Vertex => [
		Math.round(x) + Math.sign(vertex[0] - middle[0]!),
		Math.round(y) + Math.sign(vertex[1] - middle[1]!),
		0,
	])
}
