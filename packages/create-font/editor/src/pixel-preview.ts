/** The grid lives in font units. A positive origin offset moves the
 * sampling lattice left without changing a point in the drawing. */
export function pixelWindow(
	unitsPerEm: number,
	ppem: number,
	offset: number,
	scale: number,
	originX: number,
	baseline: number,
	width: number,
	height: number,
) {
	const step = unitsPerEm / ppem
	const screenStep = step * scale
	if (!(screenStep >= 1) || !Number.isFinite(screenStep)) return null
	const left = Math.floor(-originX / screenStep + offset)
	const bottom = Math.floor((baseline - height) / screenStep)
	const columns = Math.ceil((width - originX) / screenStep + offset) - left
	const rows = Math.ceil(baseline / screenStep) - bottom
	if (
		!(columns > 0 && rows > 0) ||
		columns * rows > 4_194_304 ||
		Math.max(columns, rows) > 8192
	)
		return null
	return { step, x: (left - offset) * step, y: bottom * step, columns, rows }
}
type PixelWindow = NonNullable<ReturnType<typeof pixelWindow>>

/** Render the same closed, nonzero path as the editor fill. Canvas row zero
 * is the bottom row here because the editing group already flips the y axis. */
export function pixelCoverage(path: string, grid: PixelWindow, ink: string) {
	const bitmap = document.createElement("canvas")
	bitmap.width = grid.columns
	bitmap.height = grid.rows
	const context = bitmap.getContext("2d")
	if (!context) return null
	const { step, x, y } = grid
	context.setTransform(1 / step, 0, 0, 1 / step, -x / step, -y / step)
	context.fillStyle = ink
	context.fill(new Path2D(path), "nonzero")
	return bitmap
}

export function pixelGridPath(grid: PixelWindow) {
	const { step, x, y, columns, rows } = grid
	const right = x + columns * step
	const top = y + rows * step
	const lines: string[] = []
	for (let i = 1; i < columns; i++) {
		const at = x + i * step
		lines.push(`M${at} ${y} L${at} ${top}`)
	}
	for (let j = 1; j < rows; j++) {
		const at = y + j * step
		lines.push(`M${x} ${at} L${right} ${at}`)
	}
	return lines.join(" ")
}
