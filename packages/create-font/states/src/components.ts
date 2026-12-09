import type { EditorComponentSource } from "./types.ts"

/**
 * A 2×3 affine matrix mapping (x, y) to
 * (a·x + c·y + tx, b·x + d·y + ty).
 */
export interface AffineTransform {
	readonly a: number
	readonly b: number
	readonly c: number
	readonly d: number
	readonly tx: number
	readonly ty: number
}

export const IDENTITY_TRANSFORM: AffineTransform = Object.freeze({
	a: 1,
	b: 0,
	c: 0,
	d: 1,
	tx: 0,
	ty: 0,
})

const DEGREES = Math.PI / 180

/** Exact cosine/sine for right angles so common rotations stay integral. */
function rotation(degrees: number): readonly [number, number] {
	const normalized = ((degrees % 360) + 360) % 360
	if (normalized === 0) return [1, 0]
	if (normalized === 90) return [0, 1]
	if (normalized === 180) return [-1, 0]
	if (normalized === 270) return [0, -1]
	const radians = degrees * DEGREES
	return [Math.cos(radians), Math.sin(radians)]
}

/**
 * The matrix for a component: scale, then slant, then counterclockwise
 * rotation, then translation.
 */
export function componentTransform(
	component: Pick<
		EditorComponentSource,
		"x" | "y" | "scaleX" | "scaleY" | "angle" | "slantX" | "slantY"
	>,
): AffineTransform {
	const scaleX = component.scaleX ?? 1
	const scaleY = component.scaleY ?? 1
	const slantX = Math.tan((component.slantX ?? 0) * DEGREES)
	const slantY = Math.tan((component.slantY ?? 0) * DEGREES)
	// Scale then shear: [sx, slantX·sy; slantY·sx, sy]
	const a0 = scaleX
	const b0 = slantY * scaleX
	const c0 = slantX * scaleY
	const d0 = scaleY
	const [cosine, sine] = rotation(component.angle ?? 0)
	return {
		a: cosine * a0 - sine * b0,
		b: sine * a0 + cosine * b0,
		c: cosine * c0 - sine * d0,
		d: sine * c0 + cosine * d0,
		tx: component.x,
		ty: component.y,
	}
}

export function multiplyTransforms(
	outer: AffineTransform,
	inner: AffineTransform,
): AffineTransform {
	return {
		a: outer.a * inner.a + outer.c * inner.b,
		b: outer.b * inner.a + outer.d * inner.b,
		c: outer.a * inner.c + outer.c * inner.d,
		d: outer.b * inner.c + outer.d * inner.d,
		tx: outer.a * inner.tx + outer.c * inner.ty + outer.tx,
		ty: outer.b * inner.tx + outer.d * inner.ty + outer.ty,
	}
}

export function transformPoint(
	transform: AffineTransform,
	point: Readonly<{ x: number; y: number }>,
): { x: number; y: number } {
	return {
		x: transform.a * point.x + transform.c * point.y + transform.tx,
		y: transform.b * point.x + transform.d * point.y + transform.ty,
	}
}

/** Transform a relative vector (no translation). */
export function transformVector(
	transform: AffineTransform,
	vector: Readonly<{ x: number; y: number }>,
): { x: number; y: number } {
	return {
		x: transform.a * vector.x + transform.c * vector.y,
		y: transform.b * vector.x + transform.d * vector.y,
	}
}

/** Whether the transform mirrors the outline, reversing contour direction. */
export function isMirroringTransform(transform: AffineTransform): boolean {
	return transform.a * transform.d - transform.b * transform.c < 0
}
