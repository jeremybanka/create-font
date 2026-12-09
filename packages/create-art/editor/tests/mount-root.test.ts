// @vitest-environment happy-dom

import type { SpaElement } from "@atom.io/spa"
import { onCleanup } from "@atom.io/spa"
import { jsx } from "@atom.io/spa/jsx-runtime"
import { Silo } from "atom.io"
import { describe, expect, it, vi } from "vite-plus/test"

import { styleString } from "../src/jsx-utils.ts"
import { mountRoot } from "../src/mount-root.ts"

describe("mountRoot", () => {
	it("keeps the instance while the root receives new props", () => {
		const setups = vi.fn()
		const cleanups = vi.fn()
		function Label(props: { readonly text: string }): SpaElement {
			setups()
			onCleanup(cleanups)
			return jsx("output", {
				get children() {
					return props.text
				},
			})
		}
		const host = document.createElement("section")
		const root = mountRoot(host, jsx(Label, { text: "a" }))
		const output = host.querySelector("output")
		expect(output?.textContent).toBe("a")

		root.update(jsx(Label, { text: "b" }))
		root.flush()
		expect(host.querySelector("output")).toBe(output)
		expect(output?.textContent).toBe("b")
		expect(setups).toHaveBeenCalledOnce()

		root.dispose()
		expect(cleanups).toHaveBeenCalledOnce()
		expect(host.querySelector("output")).toBeNull()
		expect(() => root.update(null)).toThrow("disposed")
	})

	it("mounts into a private store", () => {
		const silo = new Silo({
			name: "mount-root",
			lifespan: "ephemeral",
			isProduction: false,
		})
		const host = document.createElement("section")
		const root = mountRoot(host, jsx("p", { children: "private" }), {
			store: silo.store,
		})
		expect(host.textContent).toBe("private")
		root.dispose()
	})
})

describe("styleString", () => {
	it("serializes style records", () => {
		expect(
			styleString({
				left: 4,
				opacity: 0.5,
				"--tile-size": 3,
				backgroundColor: "red",
				top: 0,
				width: undefined,
			}),
		).toBe("left:4px;opacity:0.5;--tile-size:3;background-color:red;top:0;")
	})
})
