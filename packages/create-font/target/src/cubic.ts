import type { PointSource } from "./model.ts"
import type { Bounds } from "./lowering.ts"

/** Cubic contours start on-curve. Pairs of handles may wrap to that first point. */
export function isCubicContour(points: readonly PointSource[]): boolean {
	if (!points[0]?.onCurve) return false
	let handles = 0
	for (const p of points) {
		if (!p.onCurve) handles++
		else {
			if (handles !== 0 && handles !== 2) return false
			handles = 0
		}
	}
	return handles === 0 || handles === 2
}

// Find interior extrema of one coordinate by solving the derivative of
// the Bézier polynomial. A control box can substantially overstate the ink.
function includeExtrema(
	a: number,
	b: number,
	c: number,
	d: number,
	include: (value: number) => void,
) {
	const A = d - 3 * c + 3 * b - a
	const B = 2 * (c - 2 * b + a)
	const C = b - a
	const root = (t: number) => {
		if (t > 0 && t < 1) {
			const u = 1 - t
			include(
				u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d,
			)
		}
	}
	if (A === 0) {
		if (B !== 0) root(-C / B)
		return
	}
	const discriminant = B * B - 4 * A * C
	if (discriminant <= 0) return
	const q = -0.5 * (B + (B < 0 ? -1 : 1) * Math.sqrt(discriminant))
	root(q / A)
	root(C / q)
}

/** Tight unrounded ink bounds for compatible cubic source contours. */
export function getCubicBounds(
	contours: readonly (readonly PointSource[])[],
): Bounds {
	let xMin = Infinity,
		xMax = -Infinity,
		yMin = Infinity,
		yMax = -Infinity
	const x = (v: number) => {
		xMin = Math.min(xMin, v)
		xMax = Math.max(xMax, v)
	}
	const y = (v: number) => {
		yMin = Math.min(yMin, v)
		yMax = Math.max(yMax, v)
	}
	for (const contour of contours) {
		for (let i = 0; i < contour.length; i++) {
			const a = contour[i]!
			x(a.x)
			y(a.y)
			const b = contour[i + 1]
			if (!b || b.onCurve) continue
			const c = contour[i + 2]!
			const d = contour[i + 3] ?? contour[0]!
			includeExtrema(a.x, b.x, c.x, d.x, x)
			includeExtrema(a.y, b.y, c.y, d.y, y)
			i += 2
		}
	}
	return xMin === Infinity
		? { xMin: 0, xMax: 0, yMin: 0, yMax: 0 }
		: { xMin, xMax, yMin, yMax }
}

export function roundedCubicBounds(
	contours: readonly (readonly PointSource[])[],
): Bounds {
	const { xMin, xMax, yMin, yMax } = getCubicBounds(contours)
	return {
		xMin: Math.round(xMin),
		xMax: Math.round(xMax),
		yMin: Math.round(yMin),
		yMax: Math.round(yMax),
	}
}
