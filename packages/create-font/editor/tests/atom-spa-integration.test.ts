// @vitest-environment happy-dom

import type { GlyphId } from "@create-font/states"
import { Silo } from "atom.io"
import { Root, useGetter, useTimeline } from "@atom.io/spa"
import { act, h, render } from "../../../../scripts/spa-test-render.ts"
import { afterEach, describe, expect, it, vi } from "vite-plus/test"

import { AppShell } from "../src/AppShell.tsx"
import { aGlyphId, oGlyphId } from "../src/demo-font.ts"
import { createEditorWorkspace } from "../src/editor-workspace.ts"

const hosts: HTMLElement[] = []

afterEach(() => {
	for (const host of hosts) {
		act(() => render(null, host))
		host.remove()
	}
	hosts.length = 0
	vi.unstubAllGlobals()
})

describe("atom.io SPA integration", () => {
	it("places UI layout management in the tile HUD instead of the header", async () => {
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
			function (this: HTMLCanvasElement) {
				const context = {
					canvas: this,
					createImageData: (width: number, height: number) => ({
						data: new Uint8ClampedArray(width * height * 4),
						height,
						width,
					}),
					getImageData: () => ({ data: new Uint8ClampedArray(4) }),
					measureText: () => ({ width: 0 }),
				}
				return new Proxy(context, {
					get: (target, key) =>
						key in target
							? target[key as keyof typeof target]
							: () => undefined,
				}) as unknown as CanvasRenderingContext2D
			},
		)
		vi.stubGlobal(
			"fetch",
			vi.fn(async () =>
				Response.json({
					sources: [
						{ origin: "project", revision: null, layouts: [], issues: [] },
						{ origin: "home", revision: null, layouts: [], issues: [] },
					],
				}),
			),
		)
		const workspace = createEditorWorkspace()
		const host = document.createElement("div")
		document.body.append(host)
		hosts.push(host)
		act(() =>
			render(
				h(Root, {
					store: workspace.font.silo.store,
					children: h(AppShell, { workspace }),
				}),
				host,
			),
		)
		await act(async () => Promise.resolve())
		expect(
			host.querySelector("header > header-actions ui-layout-control"),
		).toBeNull()
		const hudControl = host.querySelector(
			"management-hud > hud-actions > ui-layout-control",
		)
		expect(hudControl).not.toBeNull()
		expect(
			hudControl?.closest("management-hud")?.getAttribute("aria-hidden"),
		).toBe("true")
	})

	it("exposes a keyboard-native workspace font selector", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.navigate("/glyphs")
		const changes: string[] = []
		const host = document.createElement("div")
		document.body.append(host)
		hosts.push(host)
		act(() =>
			render(
				h(Root, {
					store: workspace.font.silo.store,
					children: h(AppShell, {
						workspace,
						workspaceProject: {
							id: "alpha",
							onChange: (id: string) => {
								changes.push(id)
								return true
							},
							projects: [
								{ id: "alpha", name: "Alpha", path: "fonts/alpha" },
								{ id: "beta", name: "Beta", path: "fonts/beta" },
							],
						},
					}),
				}),
				host,
			),
		)
		const select = host.querySelector<HTMLSelectElement>(
			'select[aria-label="Active workspace font"]',
		)
		expect(select?.value).toBe("alpha")
		expect([...select!.options].map(({ text }) => text)).toEqual([
			"Alpha",
			"Beta",
		])
		act(() => {
			select!.value = "beta"
			select!.dispatchEvent(new Event("change", { bubbles: true }))
		})
		expect(changes).toEqual(["beta"])

		act(() =>
			render(
				h(Root, {
					store: workspace.font.silo.store,
					children: h(AppShell, {
						workspace,
						workspaceProject: {
							id: "alpha",
							onChange: () => false,
							projects: [{ id: "alpha", name: "Alpha", path: "fonts/alpha" }],
						},
					}),
				}),
				host,
			),
		)
		expect(
			host.querySelector('select[aria-label="Active workspace font"]'),
		).toBeNull()
		expect(host.querySelector("project-name > strong")?.textContent).toBe(
			"create-font",
		)
	})

	it("owns independently established interaction facts in granular atoms", () => {
		const workspace = createEditorWorkspace()
		const factTokens = [
			workspace.ui.selectedGlyphId,
			workspace.ui.activeMasterId,
			workspace.ui.comparisonMasterId,
			workspace.ui.selection,
			workspace.ui.previewText,
			workspace.ui.caretIndex,
			workspace.ui.textSelectionCollapsed,
			workspace.ui.textSelectionRange,
			workspace.ui.editingTextIndex,
			workspace.ui.activeTool,
			workspace.ui.selectedRuleIds,
			workspace.ui.pathname,
		]

		expect(factTokens.every((token) => token.type === "atom")).toBe(true)
		expect(new Set(factTokens.map((token) => token.key)).size).toBe(
			factTokens.length,
		)
		expect(workspace.ui.previewCoordinate.type).toBe("atom_family")
		expect(workspace.ui.activeGlyphId.type).toBe("readonly_pure_selector")
		expect(workspace.font.silo.store.atoms.has("interaction")).toBe(false)
		const assertLoadRejectsMismatchedCoWrites = () => {
			workspace.font.actions.load(workspace.document, [
				// @ts-expect-error A co-write value must match its atom's value type.
				{
					atom: workspace.ui.previewText,
					value: 42,
				},
			])
		}
		void assertLoadRejectsMismatchedCoWrites
	})

	it("notifies direct subscribers only after a transaction is fully settled", () => {
		const silo = new Silo({
			name: "settled-transaction-subscribers",
			lifespan: "ephemeral",
			isProduction: false,
		})
		const firstAtom = silo.atom({ key: "first", default: "old first" })
		const secondAtom = silo.atom({ key: "second", default: "old second" })
		const updateTransaction = silo.transaction<() => void>({
			key: "updateBoth",
			do: ({ set }) => {
				set(firstAtom, "new first")
				set(secondAtom, "new second")
			},
		})
		const snapshots: Array<readonly [string, string, string]> = []
		const readSnapshot = (source: string) => {
			snapshots.push([
				source,
				silo.getState(firstAtom),
				silo.getState(secondAtom),
			])
		}
		const unsubscribeFirst = silo.subscribe(firstAtom, () =>
			readSnapshot("first"),
		)
		const unsubscribeSecond = silo.subscribe(secondAtom, () =>
			readSnapshot("second"),
		)

		silo.runTransaction(updateTransaction)()
		unsubscribeFirst()
		unsubscribeSecond()

		expect(snapshots).toHaveLength(2)
		expect(snapshots).toEqual(
			expect.arrayContaining([
				["first", "new first", "new second"],
				["second", "new first", "new second"],
			]),
		)
	})

	it("composes an unmaterialized selector-family member inside a transaction", () => {
		const silo = new Silo({
			name: "transaction-selector-family-composition",
			lifespan: "ephemeral",
			isProduction: false,
		})
		const values = silo.atomFamily<string, string>({
			key: "compositionValues",
			default: (key) => key,
		})
		const lengths = silo.selectorFamily<number, string>({
			key: "compositionLengths",
			get:
				(key) =>
				({ get }) =>
					get(values, key).length,
		})
		const documentSelector = silo.selector<{ readonly length: number }>({
			key: "compositionDocument",
			get: ({ get }) => ({ length: get(lengths, "fresh") }),
		})
		const readDocument = silo.transaction<() => { readonly length: number }>({
			key: "readCompositionDocument",
			do: ({ get }) => get(documentSelector),
		})

		expect(silo.runTransaction(readDocument)()).toEqual({ length: 5 })
	})

	it("renders coordinated workspace transactions as settled state", () => {
		const workspace = createEditorWorkspace()
		workspace.font.silo.setState(workspace.ui.activeTool, "pen")
		const snapshots: Array<readonly [string | null, string]> = []
		function Harness() {
			const getGlyphId = useGetter(workspace.ui.selectedGlyphId)
			const getTool = useGetter(workspace.ui.activeTool)
			return () => {
				snapshots.push([getGlyphId(), getTool()])
				return null
			}
		}
		const host = document.createElement("div")
		document.body.append(host)
		hosts.push(host)
		act(() =>
			render(
				h(Root, {
					store: workspace.font.silo.store,
					children: h(Harness, {}),
				}),
				host,
			),
		)

		act(() => workspace.actions.selectGlyph(oGlyphId))

		expect(snapshots.at(-1)).toEqual([oGlyphId, "select"])
		expect(snapshots).not.toContainEqual([oGlyphId, "pen"])
	})

	it("unmounts glyph history without recreating a disposed family member", () => {
		const workspace = createEditorWorkspace()
		const removedTimeline = workspace.font.silo.findTimeline(
			workspace.font.glyphHistoryTimelines,
			oGlyphId,
		)
		function GlyphHistory(props: { readonly glyphId: GlyphId }) {
			const history = useTimeline(
				workspace.font.glyphHistoryTimelines,
				props.glyphId,
			)
			return () => {
				history.getCursor()
				return null
			}
		}
		function Harness() {
			const getActiveGlyphId = useGetter(workspace.ui.activeGlyphId)
			return () => {
				const activeGlyphId = getActiveGlyphId()
				return activeGlyphId === null
					? null
					: h(GlyphHistory, { key: activeGlyphId, glyphId: activeGlyphId })
			}
		}
		const host = document.createElement("div")
		document.body.append(host)
		hosts.push(host)
		act(() =>
			render(
				h(Root, {
					store: workspace.font.silo.store,
					children: h(Harness, {}),
				}),
				host,
			),
		)

		const source = workspace.font.read.editorSource()
		if (source === null) throw new Error("Fixture source is missing.")
		act(() =>
			workspace.actions.replaceSource({
				...source,
				glyphs: source.glyphs.filter((glyph) => glyph.id !== oGlyphId),
				cmap: source.cmap.filter((entry) => entry.glyphId !== oGlyphId),
				kerning: (source.kerning ?? []).filter(
					(pair) => pair.left !== oGlyphId && pair.right !== oGlyphId,
				),
			}),
		)
		expect(workspace.font.silo.store.timelines.has(removedTimeline.key)).toBe(
			false,
		)
	})

	it("follows the active glyph's history without remounting the hotbar", async () => {
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
			function (this: HTMLCanvasElement) {
				const context = {
					canvas: this,
					createImageData: (width: number, height: number) => ({
						data: new Uint8ClampedArray(width * height * 4),
						height,
						width,
					}),
					getImageData: () => ({ data: new Uint8ClampedArray(4) }),
					measureText: () => ({ width: 0 }),
				}
				return new Proxy(context, {
					get: (target, key) =>
						key in target
							? target[key as keyof typeof target]
							: () => undefined,
				}) as unknown as CanvasRenderingContext2D
			},
		)
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ sources: [] })),
		)
		const workspace = createEditorWorkspace()
		workspace.actions.navigate("/")
		workspace.actions.enterGlyphEdit(2, oGlyphId)
		const masterId = workspace.font.silo.getState(workspace.ui.activeMasterId)
		const advanceWidth = (): number | undefined =>
			workspace.font.read
				.editorGlyphSource(oGlyphId)
				?.layers.find((layer) => layer.masterId === masterId)?.advanceWidth
		const initialWidth = advanceWidth()
		if (initialWidth === undefined) throw new Error("Fixture layer is missing.")
		const host = document.createElement("div")
		document.body.append(host)
		hosts.push(host)
		act(() =>
			render(
				h(Root, {
					store: workspace.font.silo.store,
					children: h(AppShell, { workspace }),
				}),
				host,
			),
		)
		await act(async () => Promise.resolve())
		const hotbar = host.querySelector("action-hotbar-group")
		const undo = (): Element | null =>
			host.querySelector('action-hotbar button[aria-label="Undo"]')
		const pressUndo = (): void =>
			act(() => {
				window.dispatchEvent(
					new KeyboardEvent("keydown", {
						key: "z",
						ctrlKey: true,
						bubbles: true,
						cancelable: true,
					}),
				)
			})
		expect(hotbar).not.toBeNull()
		expect(undo()?.getAttribute("aria-disabled")).toBe("true")

		act(() =>
			workspace.font.actions.setHorizontalMetrics({
				masterId,
				glyphId: oGlyphId,
				advanceWidth: initialWidth + 40,
			}),
		)
		expect(advanceWidth()).toBe(initialWidth + 40)
		expect(undo()?.getAttribute("aria-disabled")).toBe("false")

		// Another glyph has its own, empty history; the hotbar stays mounted.
		act(() => workspace.actions.exitGlyphEdit())
		act(() => workspace.actions.enterGlyphEdit(0, aGlyphId))
		expect(host.querySelector("action-hotbar-group")).toBe(hotbar)
		expect(undo()?.getAttribute("aria-disabled")).toBe("true")
		pressUndo()
		expect(advanceWidth()).toBe(initialWidth + 40)

		act(() => workspace.actions.exitGlyphEdit())
		act(() => workspace.actions.enterGlyphEdit(2, oGlyphId))
		expect(undo()?.getAttribute("aria-disabled")).toBe("false")
		pressUndo()
		expect(advanceWidth()).toBe(initialWidth)
		expect(undo()?.getAttribute("aria-disabled")).toBe("true")
	})

	it("preserves shell-local state when active glyph history disappears", () => {
		const workspace = createEditorWorkspace()
		workspace.actions.navigate("/glyphs")
		const host = document.createElement("div")
		document.body.append(host)
		hosts.push(host)
		act(() =>
			render(
				h(Root, {
					store: workspace.font.silo.store,
					children: h(AppShell, { workspace }),
				}),
				host,
			),
		)
		const openCommands = host.querySelector<HTMLButtonElement>(
			'button[aria-label="Open Command Palette"]',
		)
		if (openCommands === null) throw new Error("Command button is missing.")
		act(() => openCommands.click())
		expect(host.querySelector("command-palette")).not.toBeNull()

		const source = workspace.font.read.editorSource()
		if (source === null) throw new Error("Fixture source is missing.")
		act(() =>
			workspace.actions.replaceSource({
				...source,
				glyphs: source.glyphs.filter((glyph) => glyph.id !== oGlyphId),
				cmap: source.cmap.filter((entry) => entry.glyphId !== oGlyphId),
				kerning: (source.kerning ?? []).filter(
					(pair) => pair.left !== oGlyphId && pair.right !== oGlyphId,
				),
			}),
		)

		expect(workspace.font.silo.getState(workspace.ui.activeGlyphId)).toBeNull()
		expect(host.querySelector("command-palette")).not.toBeNull()
	})
})
