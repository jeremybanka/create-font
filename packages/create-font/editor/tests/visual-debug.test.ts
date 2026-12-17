import type { PointId } from "@create-font/states"
import { describe, expect, it, vi } from "vite-plus/test"

import { editorControlHitRadii } from "../src/canvas-hit-testing.ts"
import {
	compatibilityNodeTraceStyle,
	compatibilityPathColor,
	DEFAULT_VISUAL_DEBUG_STATE,
	toggleVisualDebug,
	visualDebugControlRegions,
	visualDebugPaletteCommands,
} from "../src/visual-debug.ts"

const pointId = (value: string) => `point:${value}` as PointId

describe("visual debug", () => {
	it("creates palette toggles with an explicit current status", () => {
		const onToggle = vi.fn()
		const off = visualDebugPaletteCommands(
			DEFAULT_VISUAL_DEBUG_STATE,
			onToggle,
		)[0]
		expect(off).toMatchObject({
			id: "visual-debug:hit-targets",
			category: "Visual Debug",
			status: "Off",
			checked: false,
		})

		const enabled = toggleVisualDebug(DEFAULT_VISUAL_DEBUG_STATE, "hit-targets")
		const on = visualDebugPaletteCommands(enabled, onToggle)[0]
		expect(on?.status).toBe("On")
		expect(on?.checked).toBe(true)
		on?.do()
		expect(onToggle).toHaveBeenCalledWith("hit-targets")
		const compatibility = visualDebugPaletteCommands(
			DEFAULT_VISUAL_DEBUG_STATE,
			onToggle,
		)[1]
		expect(compatibility).toMatchObject({
			id: "visual-debug:compatibility",
			status: "Off",
			checked: false,
		})
	})

	it("exposes pixel preview as a visual debug command", () => {
		const toggle = vi.fn()
		const command = visualDebugPaletteCommands(
			DEFAULT_VISUAL_DEBUG_STATE,
			toggle,
		).find((c) => c.id === "visual-debug:pixel-preview")
		expect(command).toMatchObject({
			status: "Off",
			checked: false,
			category: "Visual Debug",
		})
		command?.do()
		expect(toggle).toHaveBeenCalledWith("pixel-preview")
	})

	it("assigns deterministic repeating ordinal path colors", () => {
		expect(compatibilityPathColor(0)).toBe(compatibilityPathColor(8))
		expect(compatibilityPathColor(0)).not.toBe(compatibilityPathColor(1))
		expect(compatibilityPathColor(-1)).toBe(compatibilityPathColor(7))
	})

	it("keeps compatibility traces legible at every canvas zoom", () => {
		expect(compatibilityNodeTraceStyle(1)).toEqual({
			dash: [7, 5],
			haloWidth: 4,
			strokeWidth: 1.75,
		})
		expect(compatibilityNodeTraceStyle(0.5)).toEqual({
			dash: [3.5, 2.5],
			haloWidth: 2,
			strokeWidth: 0.875,
		})
	})

	it("describes the exact effective regions, including coincident ownership", () => {
		const candidates = [
			{
				target: { kind: "node" as const, pointId: pointId("z") },
				x: 0,
				y: 0,
			},
			{
				target: { kind: "node" as const, pointId: pointId("a") },
				x: 0,
				y: 0,
			},
			{
				target: { kind: "node" as const, pointId: pointId("nearby") },
				x: 8,
				y: 0,
			},
		]
		const regions = visualDebugControlRegions(
			candidates,
			editorControlHitRadii(candidates, 1),
		)
		expect(regions).toEqual([
			{
				key: "node/point:z",
				x: 0,
				y: 0,
				radiusPx: 0,
				coincidentNonOwner: true,
			},
			{
				key: "node/point:a",
				x: 0,
				y: 0,
				radiusPx: 4,
				coincidentNonOwner: false,
			},
			{
				key: "node/point:nearby",
				x: 8,
				y: 0,
				radiusPx: 4,
				coincidentNonOwner: false,
			},
		])
	})
})
