// @vitest-environment happy-dom

import { act, h, render } from "../../../../scripts/react-test-render.ts"
import { afterEach, describe, expect, it } from "vite-plus/test"

import { makeDemoFont } from "../src/demo-font.ts"
import { createEditorWorkspace } from "../src/editor-workspace.ts"
import { FontInfo } from "../src/FontInfo.tsx"
import { StoreProvider } from "@atom.io/react"

const hosts: HTMLElement[] = []

afterEach(() => {
	for (const host of hosts) {
		render(null, host)
		host.remove()
	}
	hosts.length = 0
})

describe("FontInfo line metrics", () => {
	it("returns a typographic ascender or descender to its design value", () => {
		const demo = makeDemoFont()
		const workspace = createEditorWorkspace({
			...demo,
			metrics: { ...demo.metrics, typoAscender: demo.metrics.ascender + 200 },
		})
		const host = document.createElement("section")
		document.body.append(host)
		hosts.push(host)
		act(() =>
			render(
				h(StoreProvider, {
					store: workspace.font.silo.store,
					children: h(FontInfo, { workspace }),
				}),
				host,
			),
		)
		const resets = () =>
			[...host.querySelectorAll("number-field")].flatMap((field) => {
				const button = field.querySelector("button")
				return button === null
					? []
					: [[field.querySelector("span")?.textContent, button] as const]
			})
		// Only the field with an override offers the reset.
		expect(resets().map(([label]) => label)).toEqual(["Typo ascender"])

		act(() => resets()[0]![1].click())
		const metrics = workspace.font.silo.getState(workspace.font.atoms.metrics)
		expect(metrics).not.toHaveProperty("typoAscender")
		expect(resets()).toEqual([])
		const field = [...host.querySelectorAll("number-field")].find(
			(item) => item.querySelector("span")?.textContent === "Typo ascender",
		)
		expect(field?.querySelector("input")?.value).toBe(
			String(demo.metrics.ascender),
		)
	})
})
