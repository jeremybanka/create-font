import {
	booleanContours,
	boundsOfPoints,
	flattenCubic,
	GeometryError,
	normalizeContour,
	resolveFilledContours,
	signedArea,
	strokeIntersectionTrimsOffsets,
	windingNumber,
	type Contour,
	type StrokeJoin,
} from "@create-art/vector-geometry"

import {
	designObjectFillRule,
	geometryContours,
	inverseTransformDesignPoint,
	objectBounds,
	projectDesignObjectFillContours,
	projectDesignObjectContours,
	type Bounds,
} from "./geometry.ts"
import type {
	DesignContour,
	DesignObject,
	DesignStroke,
} from "@create-design/source"

type Point = Readonly<{ readonly x: number; readonly y: number }>

type StrokePiece = Readonly<{
	from: Point
	to: Point
	run: number
	join: StrokeJoin
}>

const CURVE_FLATNESS = 0.05
const EPSILON = 1e-7
const STROKE_TOPOLOGY_GRID = 1e-6
const STROKE_JOIN_TOLERANCES = { distance: EPSILON, parameter: EPSILON }

function strokeJoinAtPoint(
	contour: DesignContour,
	index: number,
	authoredJoin: StrokeJoin,
): StrokeJoin {
	const point = contour.points[index]
	const previous =
		contour.points[(index - 1 + contour.points.length) % contour.points.length]
	const next = contour.points[(index + 1) % contour.points.length]
	if (point === undefined || previous === undefined || next === undefined)
		return authoredJoin
	const incoming =
		point.incoming === undefined
			? { x: point.x - previous.x, y: point.y - previous.y }
			: { x: -point.incoming.x, y: -point.incoming.y }
	const outgoing =
		point.outgoing === undefined
			? { x: next.x - point.x, y: next.y - point.y }
			: point.outgoing
	const incomingLength = Math.hypot(incoming.x, incoming.y)
	const outgoingLength = Math.hypot(outgoing.x, outgoing.y)
	if (incomingLength <= EPSILON || outgoingLength <= EPSILON)
		return authoredJoin
	const sine =
		(incoming.x * outgoing.y - incoming.y * outgoing.x) /
		(incomingLength * outgoingLength)
	const cosine =
		(incoming.x * outgoing.x + incoming.y * outgoing.y) /
		(incomingLength * outgoingLength)
	return Math.abs(sine) <= 1e-6 && cosine > 0 ? "miter" : authoredJoin
}

export function flattenDesignContour(
	contour: DesignContour,
	flatness = CURVE_FLATNESS,
): readonly Point[] {
	return flattenDesignContourForStroke(contour, "miter", flatness).points
}

export function flattenDesignContourForStroke(
	contour: DesignContour,
	authoredJoin: StrokeJoin,
	flatness = CURVE_FLATNESS,
): Readonly<{
	points: readonly Point[]
	vertexJoins: readonly StrokeJoin[]
}> {
	const first = contour.points[0]
	if (first === undefined) return { points: [], vertexJoins: [] }
	const flattened: Point[] = [first]
	const vertexJoins: StrokeJoin[] = [
		strokeJoinAtPoint(contour, 0, authoredJoin),
	]
	const segmentCount = contour.points.length - (contour.closed ? 0 : 1)
	for (let index = 0; index < segmentCount; index += 1) {
		const from = contour.points[index]
		const to = contour.points[(index + 1) % contour.points.length]
		if (from === undefined || to === undefined) continue
		if (from.outgoing === undefined && to.incoming === undefined) {
			flattened.push(to)
			vertexJoins.push(
				strokeJoinAtPoint(
					contour,
					(index + 1) % contour.points.length,
					authoredJoin,
				),
			)
			continue
		}
		const first = from.outgoing ?? { x: 0, y: 0 }
		const second = to.incoming ?? { x: 0, y: 0 }
		const segment = flattenCubic(
			{
				p0: from,
				c1: { x: from.x + first.x, y: from.y + first.y },
				c2: { x: to.x + second.x, y: to.y + second.y },
				p3: to,
			},
			{ flatness },
		).slice(1)
		flattened.push(...segment)
		vertexJoins.push(
			...segment.map((_, pointIndex) =>
				pointIndex === segment.length - 1
					? strokeJoinAtPoint(
							contour,
							(index + 1) % contour.points.length,
							authoredJoin,
						)
					: "miter",
			),
		)
	}
	return { points: flattened, vertexJoins }
}

function normalizedDashArray(stroke: DesignStroke): readonly number[] {
	if (stroke.dashArray.length === 0) return []
	return stroke.dashArray.length % 2 === 0
		? stroke.dashArray
		: [...stroke.dashArray, ...stroke.dashArray]
}

function modulo(value: number, divisor: number): number {
	return ((value % divisor) + divisor) % divisor
}

function dashPhase(
	distance: number,
	stroke: DesignStroke,
): Readonly<{ painted: boolean; remaining: number }> {
	const dash = normalizedDashArray(stroke)
	if (dash.length === 0)
		return { painted: true, remaining: Number.POSITIVE_INFINITY }
	const total = dash.reduce((sum, value) => sum + value, 0)
	let phase = modulo(distance + stroke.dashOffset, total)
	for (let index = 0; index < dash.length; index += 1) {
		const length = dash[index] ?? 0
		if (phase < length || index === dash.length - 1)
			return { painted: index % 2 === 0, remaining: length - phase }
		phase -= length
	}
	return { painted: true, remaining: total }
}

function interpolate(from: Point, to: Point, amount: number): Point {
	return {
		x: from.x + (to.x - from.x) * amount,
		y: from.y + (to.y - from.y) * amount,
	}
}

function strokePieces(
	contour: DesignContour,
	stroke: DesignStroke,
	flatness = CURVE_FLATNESS,
): readonly StrokePiece[] {
	const { points, vertexJoins } = flattenDesignContourForStroke(
		contour,
		stroke.join,
		flatness,
	)
	if (points.length < 2) return []
	const pieces: StrokePiece[] = []
	let distance = 0
	let run = 0
	let previousPainted = false
	for (let index = 0; index < points.length - 1; index += 1) {
		const from = points[index]
		const to = points[index + 1]
		if (from === undefined || to === undefined) continue
		const length = Math.hypot(to.x - from.x, to.y - from.y)
		if (length <= EPSILON) continue
		let local = 0
		while (local < length - EPSILON) {
			const phase = dashPhase(distance + local, stroke)
			const take = Math.min(length - local, phase.remaining)
			if (take <= EPSILON) {
				local += Math.min(EPSILON, length - local)
				continue
			}
			if (phase.painted) {
				if (!previousPainted) run += 1
				pieces.push({
					from: interpolate(from, to, local / length),
					to: interpolate(from, to, (local + take) / length),
					run,
					join: vertexJoins[index + 1] ?? stroke.join,
				})
			}
			previousPainted = phase.painted
			local += take
		}
		distance += length
	}
	const first = pieces[0]
	const last = pieces.at(-1)
	if (
		contour.closed &&
		first !== undefined &&
		last !== undefined &&
		first.run !== last.run &&
		dashPhase(EPSILON, stroke).painted &&
		dashPhase(distance - EPSILON, stroke).painted
	) {
		return pieces.map((piece) =>
			piece.run === first.run ? { ...piece, run: last.run } : piece,
		)
	}
	return pieces
}

function unitVector(from: Point, to: Point): Point | null {
	const length = Math.hypot(to.x - from.x, to.y - from.y)
	return length <= EPSILON
		? null
		: { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

function add(left: Point, right: Point, scale = 1): Point {
	return { x: left.x + right.x * scale, y: left.y + right.y * scale }
}

function normal(direction: Point, side: 1 | -1): Point {
	return { x: -direction.y * side, y: direction.x * side }
}

function lineIntersection(
	first: Point,
	firstDirection: Point,
	second: Point,
	secondDirection: Point,
): Readonly<{
	point: Point
	firstParameter: number
	secondParameter: number
}> | null {
	const denominator =
		firstDirection.x * secondDirection.y - firstDirection.y * secondDirection.x
	if (Math.abs(denominator) <= EPSILON) return null
	const delta = { x: second.x - first.x, y: second.y - first.y }
	const firstParameter =
		(delta.x * secondDirection.y - delta.y * secondDirection.x) / denominator
	const secondParameter =
		(delta.x * firstDirection.y - delta.y * firstDirection.x) / denominator
	return {
		point: add(first, firstDirection, firstParameter),
		firstParameter,
		secondParameter,
	}
}

function segmentDistance(point: Point, from: Point, to: Point): number {
	const direction = unitVector(from, to)
	if (direction === null) return Math.hypot(point.x - from.x, point.y - from.y)
	const length = Math.hypot(to.x - from.x, to.y - from.y)
	const amount = Math.max(
		0,
		Math.min(
			length,
			(point.x - from.x) * direction.x + (point.y - from.y) * direction.y,
		),
	)
	const nearest = add(from, direction, amount)
	return Math.hypot(point.x - nearest.x, point.y - nearest.y)
}

function polygonContainsPoint(
	polygon: readonly Point[],
	point: Point,
): boolean {
	let inside = false
	for (let index = 0; index < polygon.length; index += 1) {
		const from = polygon[index]
		const to = polygon[(index + 1) % polygon.length]
		if (from === undefined || to === undefined) continue
		if (
			from.y > point.y !== to.y > point.y &&
			point.x <
				((to.x - from.x) * (point.y - from.y)) / (to.y - from.y) + from.x
		)
			inside = !inside
	}
	return inside
}

function polygonDistance(polygon: readonly Point[], point: Point): number {
	return polygonContainsPoint(polygon, point)
		? 0
		: polygonBoundaryDistance(polygon, point)
}

function polygonBoundaryDistance(
	polygon: readonly Point[],
	point: Point,
): number {
	return Math.min(
		...polygon.map((from, index) =>
			segmentDistance(
				point,
				from,
				polygon[(index + 1) % polygon.length] ?? from,
			),
		),
	)
}

function segmentBody(piece: StrokePiece, radius: number): readonly Point[] {
	const direction = unitVector(piece.from, piece.to)
	if (direction === null) return []
	const offset = normal(direction, 1)
	return [
		add(piece.from, offset, radius),
		add(piece.to, offset, radius),
		add(piece.to, offset, -radius),
		add(piece.from, offset, -radius),
	]
}

function capPolygon(
	point: Point,
	direction: Point,
	radius: number,
	start: boolean,
): readonly Point[] {
	const along = start ? { x: -direction.x, y: -direction.y } : direction
	const offset = normal(direction, 1)
	return [
		add(point, offset, radius),
		add(add(point, along, radius), offset, radius),
		add(add(point, along, radius), offset, -radius),
		add(point, offset, -radius),
	]
}

function joinPolygons(
	first: StrokePiece,
	second: StrokePiece,
	join: StrokeJoin,
	miterLimit: number,
	radius: number,
): readonly (readonly Point[])[] {
	if (first.run !== second.run) return []
	const incoming = unitVector(first.from, first.to)
	const outgoing = unitVector(second.from, second.to)
	if (incoming === null || outgoing === null) return []
	const vertex = first.to
	const turn = incoming.x * outgoing.y - incoming.y * outgoing.x
	const incomingLength = Math.hypot(
		first.to.x - first.from.x,
		first.to.y - first.from.y,
	)
	const outgoingLength = Math.hypot(
		second.to.x - second.from.x,
		second.to.y - second.from.y,
	)
	return ([1, -1] as const).map((side) => {
		const firstEdge = add(vertex, normal(incoming, side), radius)
		const secondEdge = add(vertex, normal(outgoing, side), radius)
		if (join !== "miter") return [vertex, firstEdge, secondEdge]
		const miter = lineIntersection(firstEdge, incoming, secondEdge, outgoing)
		if (
			miter === null ||
			Math.hypot(miter.point.x - vertex.x, miter.point.y - vertex.y) >
				miterLimit * radius + EPSILON
		)
			return [vertex, firstEdge, secondEdge]
		const outer = turn * side < 0
		const validIntersection = outer
			? miter.firstParameter >= -EPSILON && miter.secondParameter <= EPSILON
			: strokeIntersectionTrimsOffsets(
					miter,
					incomingLength,
					outgoingLength,
					STROKE_JOIN_TOLERANCES,
				)
		return validIntersection
			? [vertex, firstEdge, miter.point, secondEdge]
			: [vertex, firstEdge, secondEdge]
	})
}

function contourStrokeDistance(
	contour: DesignContour,
	stroke: DesignStroke,
	point: Point,
): number {
	const radius = stroke.width / 2
	const pieces = strokePieces(contour, stroke)
	if (radius <= 0 || pieces.length === 0) return Number.POSITIVE_INFINITY
	let distance = Number.POSITIVE_INFINITY
	const firstByRun = new Map<number, number>()
	const lastByRun = new Map<number, number>()
	const cyclicRun =
		contour.closed && pieces[0]?.run === pieces.at(-1)?.run
			? pieces[0]?.run
			: undefined
	for (const [index, piece] of pieces.entries()) {
		firstByRun.set(piece.run, firstByRun.get(piece.run) ?? index)
		lastByRun.set(piece.run, index)
		distance = Math.min(
			distance,
			polygonDistance(segmentBody(piece, radius), point),
		)
	}
	for (const [index, piece] of pieces.entries()) {
		const direction = unitVector(piece.from, piece.to)
		if (direction === null) continue
		for (const [capPoint, start, applies] of [
			[piece.from, true, firstByRun.get(piece.run) === index],
			[piece.to, false, lastByRun.get(piece.run) === index],
		] as const) {
			if (!applies || piece.run === cyclicRun) continue
			if (stroke.cap === "round")
				distance = Math.min(
					distance,
					Math.max(
						0,
						Math.hypot(point.x - capPoint.x, point.y - capPoint.y) - radius,
					),
				)
			else if (stroke.cap === "square")
				distance = Math.min(
					distance,
					polygonDistance(
						capPolygon(capPoint, direction, radius, start),
						point,
					),
				)
		}
		const next = pieces[index + 1] ?? (contour.closed ? pieces[0] : undefined)
		if (next === undefined || next.run !== piece.run) continue
		if (stroke.join === "round")
			distance = Math.min(
				distance,
				Math.max(
					0,
					Math.hypot(point.x - piece.to.x, point.y - piece.to.y) - radius,
				),
			)
		else
			for (const polygon of joinPolygons(
				piece,
				next,
				stroke.join,
				stroke.miterLimit,
				radius,
			))
				distance = Math.min(distance, polygonDistance(polygon, point))
	}
	return distance
}

/** Open contours use the centered stroke because they have no authored inside. */
export function supportsDesignStrokeAlignment(
	geometry: DesignObject["geometry"],
): boolean {
	if (geometry.kind === "path")
		return geometry.contours.every(({ closed }) => closed)
	return (
		geometry.kind === "rectangle" ||
		geometry.kind === "ellipse" ||
		geometry.kind === "text"
	)
}

function circlePolygon(
	center: Point,
	radius: number,
	flatness: number,
): readonly Point[] {
	// A multiple of four retains exact axis extrema.
	const step = Math.acos(Math.max(0, 1 - flatness / radius))
	const count = Math.max(8, Math.ceil(Math.PI / (4 * step)) * 4)
	return Array.from({ length: count }, (_, index) => {
		const angle = (index / count) * 2 * Math.PI
		return {
			x: center.x + radius * Math.cos(angle),
			y: center.y + radius * Math.sin(angle),
		}
	})
}

function alignedStrokeDashDots(
	contour: DesignContour,
	stroke: DesignStroke,
	flatness: number,
): (readonly Point[])[] {
	if (stroke.cap === "butt") return []
	const dotOffsets: number[] = []
	let period = 0
	for (const [index, length] of normalizedDashArray(stroke).entries()) {
		if (index % 2 === 0 && length === 0) dotOffsets.push(period)
		period += length
	}
	if (dotOffsets.length === 0 || period <= EPSILON) return []

	const points = flattenDesignContour(contour, flatness)
	const dots: (readonly Point[])[] = []
	let traversed = 0
	for (const [index, from] of points.slice(0, -1).entries()) {
		const to = points[index + 1] ?? from
		const direction = unitVector(from, to)
		if (direction === null) continue
		const length = Math.hypot(to.x - from.x, to.y - from.y)
		for (const offset of dotOffsets) {
			const first = modulo(offset - stroke.dashOffset - traversed, period)
			for (let distance = first; distance < length; distance += period) {
				const point = add(from, direction, distance)
				if (stroke.cap === "round")
					dots.push(circlePolygon(point, stroke.width, flatness))
				else
					dots.push(
						capPolygon(point, direction, stroke.width, true),
						capPolygon(point, direction, stroke.width, false),
					)
			}
		}
		traversed += length
	}
	return dots
}

function alignedStrokePolygons(
	contour: DesignContour,
	stroke: DesignStroke,
	flatness: number,
): readonly (readonly Point[])[] {
	const radius = stroke.width
	const pieces = strokePieces(contour, stroke, flatness)
	const polygons = alignedStrokeDashDots(contour, stroke, flatness)
	for (const [index, piece] of pieces.entries()) {
		const direction = unitVector(piece.from, piece.to)
		if (direction === null) continue
		polygons.push(segmentBody(piece, radius))
		const previous = pieces[index - 1] ?? pieces.at(-1)
		const next = pieces[index + 1] ?? pieces[0]
		const joinedAtStart =
			previous?.run === piece.run &&
			Math.hypot(previous.to.x - piece.from.x, previous.to.y - piece.from.y) <=
				EPSILON
		const joinedAtEnd =
			next?.run === piece.run &&
			Math.hypot(next.from.x - piece.to.x, next.from.y - piece.to.y) <= EPSILON
		for (const [point, start, joined] of [
			[piece.from, true, joinedAtStart],
			[piece.to, false, joinedAtEnd],
		] as const) {
			if (joined) continue
			if (stroke.cap === "round")
				polygons.push(circlePolygon(point, radius, flatness))
			else if (stroke.cap === "square")
				polygons.push(capPolygon(point, direction, radius, start))
		}
		if (!joinedAtEnd) continue
		if (piece.join === "round")
			polygons.push(circlePolygon(piece.to, radius, flatness))
		else
			polygons.push(
				...joinPolygons(piece, next, piece.join, stroke.miterLimit, radius),
			)
	}
	return polygons
}

function resolveStrokeRegion(
	contours: readonly Contour[],
	fillRule: "evenodd" | "nonzero",
): readonly Contour[] {
	if (contours.length === 0) return []
	try {
		return resolveFilledContours(contours, {
			fillRule,
			tolerances: { normalization: STROKE_TOPOLOGY_GRID },
		})
	} catch (error) {
		if (error instanceof GeometryError && error.code === "DEGENERATE_CONTOUR")
			return []
		throw error
	}
}

function localStrokeCenterlines(
	object: DesignObject,
): readonly DesignContour[] {
	if (
		object.geometry.kind !== "path" ||
		!object.geometry.contours.some(({ points }) =>
			points.some(({ corner }) => corner !== undefined),
		)
	)
		return geometryContours(object.geometry, object.id)
	// Live corners are lowered after the transform by the fill renderer.
	return projectDesignObjectContours(object).flatMap((contour) => {
		const points = contour.points.map((point) =>
			inverseTransformDesignPoint(object.transform, point),
		)
		return points.every((point) => point !== null)
			? [{ ...contour, points }]
			: []
	})
}

function contourPerimeter(contours: readonly Contour[]): number {
	let perimeter = 0
	for (const { points } of contours)
		for (const [index, point] of points.entries()) {
			const next = points[(index + 1) % points.length] ?? point
			perimeter += Math.hypot(next.x - point.x, next.y - point.y)
		}
	return perimeter
}

function designContoursFromRegion(
	region: readonly Contour[],
	prefix: string,
): readonly DesignContour[] {
	return region.map(({ points }, index) => ({
		id: `${prefix}:${index}`,
		closed: true,
		points: points.map(({ x, y }, point) => ({
			id: `${prefix}:${index}:${point}`,
			x,
			y,
		})),
	}))
}

function strokeBoundaryKey(contour: Contour): string | undefined {
	try {
		const { points } = normalizeContour(contour, {
			tolerances: { normalization: STROKE_TOPOLOGY_GRID },
		})
		return points.map(({ x, y }) => `${x},${y}`).join(" ")
	} catch (error) {
		if (error instanceof GeometryError && error.code === "DEGENERATE_CONTOUR")
			return undefined
		throw error
	}
}

function resolvedStrokeBoundaries(
	boundaries: readonly Contour[],
	authored: readonly Readonly<{
		centerline: DesignContour
		polyline: Contour
	}>[],
	prefix: string,
): readonly DesignContour[] {
	const centerlineByKey = new Map<string, DesignContour>()
	for (const { centerline, polyline } of authored) {
		const key = strokeBoundaryKey(polyline)
		if (key !== undefined && !centerlineByKey.has(key))
			centerlineByKey.set(key, centerline)
	}
	return designContoursFromRegion(boundaries, prefix).map((boundary) => {
		const key = strokeBoundaryKey(boundary)
		return (
			(key === undefined ? undefined : centerlineByKey.get(key)) ?? boundary
		)
	})
}

const alignedStrokeCache = new WeakMap<DesignObject, AlignedDesignStroke>()

type AlignedDesignStroke = Readonly<{
	alignment: "inside" | "outside"
	object: DesignObject & {
		readonly geometry: Extract<
			DesignObject["geometry"],
			{ readonly kind: "path" }
		>
	}
}>

/** Projects a one-sided stroke as a filled path in the object's local space. */
export function projectDesignAlignedStroke(
	object: DesignObject,
): AlignedDesignStroke | null {
	const stroke = object.appearance.stroke
	const alignment = stroke?.alignment
	if (
		stroke === undefined ||
		stroke.width === 0 ||
		(alignment !== "inside" && alignment !== "outside") ||
		object.geometry.kind === "text" ||
		!supportsDesignStrokeAlignment(object.geometry)
	)
		return null
	const cached = alignedStrokeCache.get(object)
	if (cached !== undefined) return cached
	const flatness = Math.min(0.01, Math.max(stroke.width / 16, 1e-6))
	const centerlines =
		stroke.width <= EPSILON ? [] : localStrokeCenterlines(object)
	const authoredBoundaries = centerlines.flatMap((centerline) => {
		const points = flattenDesignContour(centerline, flatness).slice(0, -1)
		return points.length < 3
			? []
			: [{ centerline, polyline: { closed: true, points } }]
	})
	const flattened = authoredBoundaries.map(({ polyline }) => polyline)
	const fill = resolveStrokeRegion(flattened, designObjectFillRule(object))
	// Keep authored starts and directions wherever Boolean resolution leaves a
	// boundary intact, even when it removes seams from other subpaths.
	const pointCount = flattened.reduce(
		(sum, { points }) => sum + points.length,
		0,
	)
	const boundaries =
		contourPerimeter(flattened) - contourPerimeter(fill) > pointCount * 2e-6
			? resolvedStrokeBoundaries(
					fill,
					authoredBoundaries,
					`${object.id}:boundary`,
				)
			: centerlines
	const band =
		fill.length === 0
			? []
			: resolveStrokeRegion(
					boundaries
						.flatMap((contour) =>
							alignedStrokePolygons(contour, stroke, flatness),
						)
						.flatMap((points) => {
							const area = signedArea(points)
							return area === 0
								? []
								: [
										{
											closed: true,
											points: area > 0 ? points : points.toReversed(),
										},
									]
						}),
					"nonzero",
				)
	const region =
		band.length === 0
			? []
			: alignment === "outside"
				? booleanContours([band], { operation: "difference", clips: [fill] })
				: booleanContours([band, fill], { operation: "intersection" })
	const projected: AlignedDesignStroke = {
		alignment,
		object: {
			...object,
			geometry: {
				kind: "path",
				contours: designContoursFromRegion(region, `${object.id}:stroke`),
			},
			appearance: { fill: { swatchId: stroke.swatchId } },
		},
	}
	alignedStrokeCache.set(object, projected)
	return projected
}

export function objectFillContainsPoint(
	object: DesignObject,
	point: Point,
): boolean {
	if (object.appearance.fill === undefined) return false
	return objectGeometryContainsPoint(object, point)
}

/** Tests closed geometry containment independently from whether it is painted. */
export function objectGeometryContainsPoint(
	object: DesignObject,
	point: Point,
): boolean {
	return createDesignObjectGeometryHitTest(object).containsPoint(point)
}

/** Precomputes flattened geometry for repeated clipping and hit-test probes. */
export function createDesignObjectGeometryHitTest(
	object: DesignObject,
): Readonly<{ containsPoint(point: Point): boolean }> {
	const contours = projectDesignObjectFillContours(object)
		.filter(({ points }) => points.length >= 3)
		.map((contour) => flattenDesignContour(contour))
	const fillRule = designObjectFillRule(object)
	return Object.freeze({
		containsPoint(point: Point): boolean {
			let totalWinding = 0
			for (const contour of contours) {
				const result = windingNumber(point, contour)
				if (result.classification === "boundary") return true
				totalWinding += result.winding
			}
			return fillRule === "evenodd"
				? Math.abs(totalWinding) % 2 === 1
				: totalWinding !== 0
		},
	})
}

export function objectStrokeDistance(
	object: DesignObject,
	point: Point,
): number {
	const stroke = object.appearance.stroke
	if (stroke === undefined || stroke.width === 0)
		return Number.POSITIVE_INFINITY
	const aligned = projectDesignAlignedStroke(object)
	if (aligned !== null) {
		const contours = projectDesignObjectContours(aligned.object)
		if (objectGeometryContainsPoint(aligned.object, point)) return 0
		return Math.min(
			...contours.map((contour) =>
				polygonBoundaryDistance(contour.points, point),
			),
		)
	}
	return Math.min(
		...projectDesignObjectContours(object).map((contour) =>
			contourStrokeDistance(contour, stroke, point),
		),
	)
}

export function objectCenterlineDistance(
	object: DesignObject,
	point: Point,
): number {
	return Math.min(
		...projectDesignObjectContours(object).flatMap((contour) => {
			const points = flattenDesignContour(contour)
			return points
				.slice(1)
				.map((to, index) => segmentDistance(point, points[index] ?? to, to))
		}),
	)
}

function includeCircle(points: Point[], center: Point, radius: number): void {
	points.push(
		{ x: center.x - radius, y: center.y - radius },
		{ x: center.x + radius, y: center.y + radius },
	)
}

function contourStrokeBounds(
	contour: DesignContour,
	stroke: DesignStroke,
): Bounds | null {
	const radius = stroke.width / 2
	const pieces = strokePieces(contour, stroke)
	if (radius <= 0 || pieces.length === 0) return null
	const points: Point[] = []
	const firstByRun = new Map<number, number>()
	const lastByRun = new Map<number, number>()
	const cyclicRun =
		contour.closed && pieces[0]?.run === pieces.at(-1)?.run
			? pieces[0]?.run
			: undefined
	for (const [index, piece] of pieces.entries()) {
		firstByRun.set(piece.run, firstByRun.get(piece.run) ?? index)
		lastByRun.set(piece.run, index)
		points.push(...segmentBody(piece, radius))
	}
	for (const [index, piece] of pieces.entries()) {
		const direction = unitVector(piece.from, piece.to)
		if (direction === null) continue
		for (const [capPoint, start, applies] of [
			[piece.from, true, firstByRun.get(piece.run) === index],
			[piece.to, false, lastByRun.get(piece.run) === index],
		] as const) {
			if (!applies || piece.run === cyclicRun) continue
			if (stroke.cap === "round") includeCircle(points, capPoint, radius)
			else if (stroke.cap === "square")
				points.push(...capPolygon(capPoint, direction, radius, start))
		}
		const next = pieces[index + 1] ?? (contour.closed ? pieces[0] : undefined)
		if (next === undefined || next.run !== piece.run) continue
		if (stroke.join === "round") includeCircle(points, piece.to, radius)
		else
			for (const polygon of joinPolygons(
				piece,
				next,
				stroke.join,
				stroke.miterLimit,
				radius,
			))
				points.push(...polygon)
	}
	return boundsOfPoints(points)
}

function unionBounds(left: Bounds | null, right: Bounds | null): Bounds | null {
	if (left === null) return right
	if (right === null) return left
	return {
		minX: Math.min(left.minX, right.minX),
		minY: Math.min(left.minY, right.minY),
		maxX: Math.max(left.maxX, right.maxX),
		maxY: Math.max(left.maxY, right.maxY),
	}
}

export function visibleObjectBounds(object: DesignObject): Bounds | null {
	if (
		object.geometry.kind === "image" ||
		object.geometry.kind === "artboard-link"
	)
		return objectBounds(object)
	let bounds =
		object.appearance.fill === undefined ? null : objectBounds(object)
	const stroke = object.appearance.stroke
	if (stroke === undefined || stroke.width === 0) return bounds
	const aligned = projectDesignAlignedStroke(object)
	if (aligned !== null)
		return unionBounds(
			bounds,
			boundsOfPoints(
				projectDesignObjectContours(aligned.object).flatMap(
					({ points }) => points,
				),
			),
		)
	for (const contour of projectDesignObjectContours(object))
		bounds = unionBounds(bounds, contourStrokeBounds(contour, stroke))
	return bounds
}

export function objectBoundsFor(
	object: DesignObject,
	kind: "geometric" | "visible",
): Bounds | null {
	return kind === "geometric"
		? objectBounds(object)
		: visibleObjectBounds(object)
}
