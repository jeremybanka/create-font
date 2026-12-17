// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from "vite-plus/test"
import {
	pixelWindow,
	pixelGridPath,
	pixelCoverage,
} from "../src/pixel-preview.ts"

describe("pixel preview", () => {
	afterEach(() => {
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
	})
	it("samples closed ink at the requested phase without an extra y flip", () => {
		const setTransform = vi.fn()
		const fill = vi.fn()
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
			setTransform,
			fill,
		} as unknown as CanvasRenderingContext2D)
		vi.stubGlobal(
			"Path2D",
			class {
				readonly path: string
				constructor(path: string) {
					this.path = path
				}
			},
		)
		const path = "M0 0 L30 0 L30 60 Z"
		const grid = pixelWindow(1000, 10, 0.5, 1, 100, 150, 300, 250)!
		const bitmap = pixelCoverage(path, grid, "#123456")
		expect(bitmap?.width).toBe(4)
		expect(bitmap?.height).toBe(3)
		expect(setTransform).toHaveBeenCalledWith(0.01, 0, 0, 0.01, 1.5, 1)
		expect(fill).toHaveBeenCalledWith(
			expect.objectContaining({ path }),
			"nonzero",
		)
	})

	it("anchors cells on the glyph origin and baseline, including negative coordinates", () => {
		const grid = pixelWindow(1728, 12, 0, 0.5, 95, 100, 200, 165)!
		expect(grid).toEqual({ step: 144, x: -288, y: -144, columns: 4, rows: 3 })
		expect(pixelGridPath(grid)).toBe(
			"M-144 -144 L-144 288 M0 -144 L0 288 M144 -144 L144 288 M-288 0 L288 0 M-288 144 L288 144",
		)
	})
	it("preserves the sampling phase when panning or zooming and responds to changes in em size", () => {
		for (const scale of [0.18, 0.5, 1.5]) {
			const grid = pixelWindow(1000, 16, 0.5, scale, -200.25, 10.125, 600, 200)!
			expect(grid.step).toBe(62.5)
			expect(Number.isInteger(grid.x / grid.step + 0.5)).toBe(true)
			expect(Number.isInteger(grid.y / grid.step)).toBe(true)
			expect(grid.columns * grid.step * scale).toBeGreaterThanOrEqual(600)
			expect(grid.rows * grid.step * scale).toBeGreaterThanOrEqual(200)
		}
		expect(pixelWindow(1000, 32, 0, 1, 0, 0, 600, 200)?.step).toBe(31.25)
	})
	it("avoids allocating unbounded buffers when zoomed out", () => {
		expect(pixelWindow(1000, 128, 0, 0.01, 0, 0, 1280, 800)).toBeNull()
		expect(pixelWindow(1000, 0, 0, 1, 0, 0, 1280, 800)).toBeNull()
		expect(pixelWindow(128, 128, 0, 1, 0, 0, 8192, 8192)).toBeNull()
	})
})
