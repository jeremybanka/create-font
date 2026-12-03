import assert from "node:assert/strict"

import type { Project, WorkspaceStatus } from "../project.ts"
import { withChromium } from "./chromium.ts"

const [url, chromium, report] = process.argv.slice(2)
if (!url || !chromium || !report)
	throw new Error(
		"Usage: history.ts <workspace-url> <chromium-path> <report-dir>",
	)

await withChromium(
	url,
	chromium,
	report,
	async ({ cdp, evalJs, size, click, capture, until, status, exceptions }) => {
		const current = async () =>
			(await (await fetch(url + "/api/project")).json()) as {
				project: Project
				revision: string
			}
		const playPosition = async () =>
			(await current()).project.menus[0]!.layers.find(
				({ id }) => id === "play",
			)!.box.x
		const durableBuild = async (previous?: string) =>
			until(async () => {
				const value = await status()
				if (value.stage === "Ready" && value.playable?.build !== previous)
					return value.playable
			}, "compiled revision") as Promise<
				NonNullable<WorkspaceStatus["playable"]>
			>
		const yellow = (x: number, y: number) =>
			evalJs<boolean>(`(() => {
		const [r,g,b] = document.querySelector("#player").getContext("2d").getImageData(${x},${y},1,1).data;
		return r > 210 && g > 155 && b < 160;
	})()`)
		const disabled = (id: string) =>
			evalJs<boolean>(`document.querySelector("#${id}").disabled`)
		const shortcut = async (modifiers: number) => {
			const key = modifiers === 10 ? "Z" : "z"
			const parameters = {
				key,
				code: "KeyZ",
				modifiers,
				windowsVirtualKeyCode: 90,
			}
			await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...parameters })
			await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...parameters })
		}

		await size(1440, 1060)
		await cdp("Page.navigate", { url })
		const initial = await durableBuild()
		await until(() => yellow(448, 182), "initial compiled root menu focus")
		assert.equal(await disabled("undo-edit"), true)
		assert.equal(await disabled("redo-edit"), true)
		const [x, y, scale] = await evalJs<[number, number, number]>(`(() => {
		const b = document.querySelector("#stage").getBoundingClientRect();
		return [b.x + 544 * b.width / 720, b.y + 188 * b.height / 480, b.width / 720];
	})()`)
		await cdp("Input.dispatchMouseEvent", {
			type: "mousePressed",
			x,
			y,
			button: "left",
			buttons: 1,
			clickCount: 1,
		})
		for (const dx of [8, 16, 24]) {
			await cdp("Input.dispatchMouseEvent", {
				type: "mouseMoved",
				x: x + dx * scale,
				y,
				button: "left",
				buttons: 1,
			})
		}
		await until(
			() => evalJs('document.querySelector("#x").value === "470"'),
			"gesture preview follows the pointer",
		)
		assert.equal(await playPosition(), 446)
		assert.equal(await disabled("undo-edit"), true)
		await cdp("Input.dispatchMouseEvent", {
			type: "mouseReleased",
			x: x + 24 * scale,
			y,
			button: "left",
			clickCount: 1,
		})
		const moved = await durableBuild(initial.build)
		assert.equal(await playPosition(), 470)
		await until(() => yellow(472, 180), "new authored focus after drag")
		assert.equal(await yellow(448, 182), false)

		await shortcut(2)
		const undone = await durableBuild(moved.build)
		assert.equal(await playPosition(), 446)
		assert.equal(await evalJs('document.querySelector("#x").value'), "446")
		assert.equal(
			await disabled("undo-edit"),
			true,
			"a drag with several pointer moves is one undo step",
		)
		assert.equal(await disabled("redo-edit"), false)
		await until(
			() => yellow(448, 182),
			"compiled focus restored by keyboard Undo",
		)

		await click("#redo-edit")
		const redone = await durableBuild(undone.build)
		assert.equal(await playPosition(), 470)
		await until(
			() => yellow(472, 180),
			"compiled focus restored by toolbar Redo",
		)
		assert.equal(redone.encoded, false)

		await click("#subtitle-mode")
		await evalJs(
			'document.querySelector("#subtitle-size").focus(); document.querySelector("#subtitle-size").select()',
		)
		await cdp("Input.insertText", { text: "2" })
		assert.equal(
			await evalJs('document.querySelector("#subtitle-size").value'),
			"2",
		)
		await cdp("Input.insertText", { text: "4" })
		assert.equal(
			await evalJs('document.querySelector("#subtitle-size").value'),
			"24",
		)
		assert.equal((await current()).project.title.subtitles.style, undefined)
		await evalJs('document.querySelector("#subtitle-size").blur()')
		const styled = await durableBuild(redone.build)
		assert.equal((await current()).project.title.subtitles.style?.size, 24)
		await click("#undo-edit")
		const styleUndone = await durableBuild(styled.build)
		assert.equal((await current()).project.title.subtitles.style, undefined)
		assert.equal(
			await evalJs('document.querySelector("#subtitle-size").value'),
			"20",
		)
		await shortcut(10)
		const styleRedone = await durableBuild(styleUndone.build)
		assert.equal((await current()).project.title.subtitles.style?.size, 24)
		assert.equal(styleRedone.encoded, false)

		await click("#inspect-state")
		await until(
			() =>
				evalJs(
					'document.querySelector("[data-testid=atom-io-devtools]")?.getBoundingClientRect().width > 0',
				),
			"official inspector opens",
		)
		const chrome = await evalJs<{
			editorToken: string
			inspectorToken: string
			editorPadding: string
			inspectorPadding: string
			panelBackground: string
			contentBackground: string
		}>(`(() => {
			const inspector = document.querySelector("#state-inspector");
			const probe = document.createElement("button");
			inspector.append(probe);
			const editorStyle = getComputedStyle(document.querySelector("#inspect-state"));
			const panelStyle = getComputedStyle(inspector.querySelector("debugger-panel"));
			const result = {
				editorToken: editorStyle.getPropertyValue("--purple").trim(),
				inspectorToken: panelStyle.getPropertyValue("--purple").trim(),
				editorPadding: editorStyle.padding,
				inspectorPadding: getComputedStyle(probe).padding,
				panelBackground: panelStyle.backgroundColor,
				contentBackground: getComputedStyle(inspector.querySelector("debugger-content")).backgroundColor,
			};
			probe.remove();
			return result;
		})()`)
		assert.equal(chrome.editorToken, "#513b82")
		assert.equal(chrome.inspectorToken, "")
		assert.equal(chrome.editorPadding, "6px 9px")
		assert.notEqual(chrome.inspectorPadding, chrome.editorPadding)
		assert.notEqual(chrome.panelBackground, "rgb(252, 250, 254)")
		assert.notEqual(chrome.contentBackground, "rgba(0, 0, 0, 0)")
		await click('#state-inspector [data-testid="view-atoms"]')
		await until(
			() =>
				evalJs(
					`["project", "selection", "geometry-gesture", "source-frames", "subtitle-cues"].every(key =>
						document.querySelector("#state-inspector [data-testid=state-" + key + "]")?.getBoundingClientRect().width > 0)`,
				),
			"inspector exposes the project and editor atoms",
		)
		await click('#state-inspector [data-testid="view-timelines"]')
		await until(
			() =>
				evalJs(
					'document.querySelector("#state-inspector [data-testid=timeline-project-history]")?.getBoundingClientRect().width > 0',
				),
			"inspector exposes the project timeline",
		)
		await capture("project-timeline")

		const { project, revision } = await current()
		project.name = "Hand-edited archive"
		const response = await fetch(url + "/api/project", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ project, revision }),
		})
		assert.equal(response.status, 200)
		await until(
			() =>
				evalJs(
					'document.querySelector("#project-name").textContent === "Hand-edited archive"',
				),
			"external project refresh",
		)
		assert.equal(await disabled("undo-edit"), true)
		assert.equal(await disabled("redo-edit"), true)
		assert.deepEqual(exceptions, [])
		console.log(
			"PASS atom.io drag undo, inspector visibility and style isolation, compiled DVD undo/redo, subtitle history, and safe history rebase after external edits",
		)
	},
)
