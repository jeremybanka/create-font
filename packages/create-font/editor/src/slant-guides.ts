import {
	designToUser,
	type EditorAxisSource,
	type EditorMasterSource,
} from "@create-font/states"

type Point = Readonly<{ x: number; y: number }>

export function faceSlant(
	italicAngle: number,
	axes: readonly EditorAxisSource[],
	master: EditorMasterSource | null,
) {
	const axis = axes.find((axis) => axis.tag === "slnt")
	if (!axis || !master) return italicAngle
	const design =
		master.kind === "default"
			? axis.default
			: (master.location[axis.id] ?? axis.default)
	return designToUser(axis.userMap, design)
}

// OpenType angles are clockwise from vertical. The editing group uses y up.
export function slantSlope(angle: number): number | null {
	return Number.isFinite(angle) && Math.abs(angle) < 90
		? -Math.tan((angle * Math.PI) / 180)
		: null
}

export function guideLine(
	p: Point,
	slope: number,
	bottom: number,
	top: number,
) {
	return [p.x + (bottom - p.y) * slope, bottom, p.x + (top - p.y) * slope, top]
}

// Midpoint of the projected on-curve extents in an unslanted frame.
// This is a reference for the designer, not an inferred optical center.
export function referenceCenter(points: readonly Point[], slope: number) {
	if (!points.length) return null
	let left = Infinity,
		right = -Infinity,
		bottom = Infinity,
		top = -Infinity
	for (const point of points) {
		const x = point.x - slope * point.y
		left = Math.min(left, x)
		right = Math.max(right, x)
		bottom = Math.min(bottom, point.y)
		top = Math.max(top, point.y)
	}
	const y = (bottom + top) / 2
	return { x: (left + right) / 2 + slope * y, y }
}

// Select two landmarks, or select the two edges of each of two strokes.
export function selectedAxis(points: readonly Point[]) {
	if (points.length !== 2 && points.length !== 4) return null
	const ordered = [...points].sort((a, b) => a.y - b.y)
	const half = ordered.length / 2
	if (ordered[half - 1]!.y === ordered[half]!.y) return null
	const low = referenceCenter(ordered.slice(0, half), 0)!
	const high = referenceCenter(ordered.slice(half), 0)!
	const slope = (high.x - low.x) / (high.y - low.y)
	return { low, high, slope, angle: (-Math.atan(slope) * 180) / Math.PI }
}
