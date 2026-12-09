// @vitest-environment happy-dom

import { act, h, render } from "../../../../scripts/react-test-render.ts"
import { afterEach, describe, expect, it } from "vite-plus/test"

import { makeDemoFont } from "../src/demo-font.ts"
import { createEditorWorkspace } from "../src/editor-workspace.ts"
import { GlyphInspector } from "../src/GlyphInspector.tsx"
import { StoreProvider } from "@atom.io/react"

const hosts: HTMLElement[] = []

afterEach(() => {
	for (const host of hosts) {
		render(null, host)
		host.remove()
	}
	hosts.length = 0
})

function mount(workspace: ReturnType<typeof createEditorWorkspace>) {
	const host = document.createElement("section")
	document.body.append(host)
	hosts.push(host)
	act(() =>
		render(
			h(StoreProvider, {
				store: workspace.font.silo.store,
				children: h(GlyphInspector, { workspace }),
			}),
			host,
		),
	)
	return host
}

describe("GlyphInspector component alignment", () => {
	it("says whether a composite follows its components", () => {
		const demo = makeDemoFont()
		const A = demo.glyphs.find((glyph) => glyph.name === "A")!
		const composite = {
			id: "glyph:A.copy" as typeof A.id,
			name: "A.copy",
			export: true,
			layers: A.layers.map((layer) => ({
				masterId: layer.masterId,
				advanceWidth: layer.advanceWidth,
				leftSideBearing: 0,
				contours: [],
				components: [
					{
						id: `component:A.copy:${layer.masterId}`,
						glyphId: A.id,
						x: 0,
						y: 0,
					},
				],
			})),
		} as typeof A
		const workspace = createEditorWorkspace({
			...demo,
			glyphs: [...demo.glyphs, composite],
			cmap: [...demo.cmap, { codePoint: 0xc5, glyphId: composite.id }],
		})
		workspace.font.silo.setState(workspace.ui.previewText, "\u00c5")
		workspace.font.silo.setState(workspace.ui.caretIndex, 0)
		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBe(
			composite.id,
		)
		const host = mount(workspace)
		const label = () => {
			const terms = [...host.querySelectorAll("dt")]
			return terms.find((term) => term.textContent === "Components")
				?.nextElementSibling?.textContent
		}
		expect(label()).toBe("Aligned")
		act(() =>
			workspace.font.actions.setHorizontalMetrics({
				masterId: workspace.font.silo.getState(workspace.ui.activeMasterId),
				glyphId: composite.id,
				advanceWidth: 999,
			}),
		)
		expect(label()).toBe("Aligned, own width")
	})
})

describe("GlyphInspector metrics keys", () => {
	it("sets a key and updates the glyph's metrics from it", () => {
		const workspace = createEditorWorkspace()
		const glyphId = workspace.font.silo.getState(workspace.ui.activeGlyphId)!
		const host = document.createElement("section")
		document.body.append(host)
		hosts.push(host)
		act(() =>
			render(
				h(StoreProvider, {
					store: workspace.font.silo.store,
					children: h(GlyphInspector, { workspace }),
				}),
				host,
			),
		)
		const input = host.querySelector('[aria-label="Left metrics key"]')
		if (!(input instanceof HTMLInputElement))
			throw new Error("Left metrics key input did not mount.")
		expect(input.value).toBe("")
		act(() => {
			input.focus()
			input.value = "=40"
			input.blur()
		})
		const glyph = () =>
			workspace.font.read
				.editorSource()!
				.glyphs.find((item) => item.id === glyphId)!
		expect(glyph().metricsKeys).toEqual({ left: "=40" })

		const update = [...host.querySelectorAll("button")].find(
			(button) => button.textContent === "Update glyph",
		)!
		act(() => update.click())
		for (const layer of glyph().layers) {
			const xs = layer.contours.flatMap((contour) =>
				contour.points.map((point) => point.x),
			)
			if (xs.length > 0) expect(Math.min(...xs)).toBe(40)
		}
		expect(host.querySelector('p[role="status"]')?.textContent).toBe(
			"Updated 1 glyph.",
		)
		act(() => update.click())
		expect(host.querySelector('p[role="status"]')?.textContent).toBe(
			"Metrics already match their keys.",
		)
	})
})
