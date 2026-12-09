// @vitest-environment happy-dom

import type { SpaElement } from "@atom.io/spa"
import { Root, useGetter, useTimeline } from "@atom.io/spa"
import { act, h, render } from "../../../../scripts/spa-test-render.ts"
import { afterEach, describe, expect, it } from "vite-plus/test"

import {
	createDesignEditorState,
	DESIGN_HISTORY_UNDO_LIMIT,
	type DesignEditorState,
} from "../src/design-editor-state.ts"
import { createInitialDocument } from "../src/document.ts"
import { createDesignPersistenceState } from "../src/persistence.ts"

const hosts: HTMLElement[] = []

afterEach(() => {
	for (const host of hosts) render(null, host)
	hosts.length = 0
})

function StateOutput(
	props: Readonly<{ state: DesignEditorState }>,
): SpaElement {
	const getDocument = useGetter(props.state.states.documentSelector)
	const history = useTimeline(props.state.documentTimeline)
	return (
		<section>
			<output data-at={history.getCursor()} data-length={history.getLength()}>
				{getDocument().title}
			</output>
			<button type="button" onClick={history.undo}>
				Undo
			</button>
			<button type="button" onClick={history.redo}>
				Redo
			</button>
		</section>
	)
}

describe("create-design atom.io SPA bindings", () => {
	it("observes the supplied Silo document and bounded timeline through a Root boundary", () => {
		const state = createDesignEditorState({
			document: { ...createInitialDocument(), title: "Initial" },
			persistence: createDesignPersistenceState(null),
			name: "spa-test",
		})
		const host = document.createElement("main")
		hosts.push(host)
		act(() =>
			render(
				h(Root, {
					store: state.silo.store,
					children: h(StateOutput, { state }),
				}),
				host,
			),
		)

		act(() => {
			for (let index = 1; index <= DESIGN_HISTORY_UNDO_LIMIT + 1; index += 1) {
				state.actions.commitDocument({
					...state.silo.getState(state.states.documentSelector),
					title: `Observed ${index}`,
				})
			}
		})

		const output = host.querySelector("output")
		expect(output?.textContent).toBe("Observed 101")
		expect(output?.getAttribute("data-at")).toBe("100")
		expect(output?.getAttribute("data-length")).toBe("100")

		const buttons = host.querySelectorAll<HTMLButtonElement>("button")
		act(() => buttons[0]?.click())
		expect(output?.textContent).toBe("Observed 100")
		expect(output?.getAttribute("data-at")).toBe("99")
		expect(output?.getAttribute("data-length")).toBe("100")

		act(() => buttons[1]?.click())
		expect(output?.textContent).toBe("Observed 101")
		expect(output?.getAttribute("data-at")).toBe("100")

		act(() => {
			state.actions.resetDocument({
				...state.silo.getState(state.states.documentSelector),
				title: "Rebased",
			})
		})
		expect(output?.textContent).toBe("Rebased")
		expect(output?.getAttribute("data-at")).toBe("0")
		expect(output?.getAttribute("data-length")).toBe("0")
	})
})
