import assert from "node:assert/strict"

import { withChromium } from "./chromium.ts"

const [url, chromium, report] = process.argv.slice(2)
if (!url || !chromium || !report)
	throw new Error(
		"Usage: authoring.ts <workspace-url> <chromium-path> <report-dir>",
	)

await withChromium(
	url,
	chromium,
	report,
	async ({ cdp, evalJs, size, change, click, key, capture, until, status }) => {
		const read = async () => (await fetch(url + "/api/project")).json()
		const initial = await read()
		assert.equal(initial.project.menuFont, "demo-serif")
		assert.ok(
			initial.project.menus[1].layers.some(
				({ kind }: { kind: string }) => kind === "rect",
			),
		)

		await size(1440, 1080)
		await cdp("Page.navigate", { url })
		const start = await until(async () => {
			const value = await status()
			if (value.stage === "Ready") return value.playable
		}, "the hand-authored project builds")
		await until(
			() =>
				evalJs(
					'Array.from(document.fonts).some(font => font.family.includes("Disc project font") && font.status === "loaded")',
				),
			"editor loads the linked TTF or OTF",
		)
		await change("#menu-select", "scenes")
		await change("#layer-select", "second")
		await click("#source-settings summary")
		await until(
			() => evalJs('!document.querySelector("#frame-number").disabled'),
			"source frame index",
		)
		await change("#frame-number", "390")
		await click("#frame-next")
		assert.equal(
			await evalJs('document.querySelector("#frame-number").value'),
			"391",
		)
		await until(
			() =>
				evalJs(
					'document.querySelector("#source-still").src.includes("frame=391") && document.querySelector("#source-still").naturalWidth > 0',
				),
			"frame 391 is shown",
		)
		const jpeg = async (frame: number) =>
			Buffer.from(
				await (await fetch(url + `/api/still?frame=${frame}`)).arrayBuffer(),
			)
		assert.notDeepEqual(
			await jpeg(390),
			await jpeg(391),
			"adjacent frame objects identify different source pictures",
		)
		await click("#use-frame")
		await change("#x", "280")
		await change("#y", "178")
		await change("#target", "chapter:night-transit")
		const menu = await until(async () => {
			const value = await status()
			if (value.stage === "Ready" && value.playable?.build !== start.build)
				return value.playable
		}, "menu fine-tune builds")
		assert.equal(menu.encoded, false)
		const edited = (await read()).project.menus[1].layers.find(
			({ id }: { id: string }) => id === "second",
		)
		assert.deepEqual(edited.still, { frame: 391 })
		assert.deepEqual(edited.action, {
			kind: "chapter",
			chapter: "night-transit",
		})
		await capture("01-menu-thumbnail")

		await click("#subtitle-mode")
		await until(
			() =>
				evalJs('document.querySelector("#subtitle-cue").options.length === 3'),
			"SRT cue list",
		)
		await change("#subtitle-cue", "2")
		await change("#subtitle-font", "demo-serif")
		await change("#subtitle-size", "24")
		await change("#subtitle-fill", "#64ebdc")
		await change("#subtitle-outlineWidth", "0")
		await change("#subtitle-shadowX", "3")
		await change("#subtitle-shadowY", "3")
		await change("#subtitle-backgroundOpacity", "0")
		await change("#subtitle-y", "356")
		const styled = await until(async () => {
			const value = await status()
			if (value.stage === "Ready" && value.playable?.build !== menu.build)
				return value.playable
		}, "subtitle fine-tune builds")
		assert.equal(styled.encoded, false)
		const style = (await read()).project.title.subtitles.style
		assert.deepEqual(
			[
				style.font,
				style.size,
				style.fill,
				style.shadowX,
				style.shadowY,
				style.backgroundOpacity,
				style.y,
			],
			["demo-serif", 24, "#64ebdc", 3, 3, 0, 356],
		)
		const tealTest = `((canvas) => {
		const data = canvas.getContext("2d").getImageData(100, 354, 520, 55).data;
		const teal = (i) => data[i] < 155 && data[i + 1] > 175 && data[i + 2] > 155 && data[i + 3] > 235;
		let text = 0;
		let shadow = 0;
		for (let y = 3; y < 55; y++) {
			for (let x = 3; x < 520; x++) {
				const i = (y * 520 + x) * 4;
				if (teal(i)) text++;
				if (data[i] < 65 && data[i + 1] < 65 && data[i + 2] < 65 && data[i + 3] > 235
					&& teal(((y - 3) * 520 + x - 3) * 4)) shadow++;
			}
		}
		return text > 100 && shadow > 40 && data[3] === 0;
	})`
		await until(
			() =>
				evalJs(`(() => {
		const image = document.querySelector("#subtitle-bitmap");
		if (image.naturalWidth !== 720) return false;
		const canvas = document.createElement("canvas");
		canvas.width = 720;
		canvas.height = 480;
		canvas.getContext("2d").drawImage(image, 0, 0);
		return ${tealTest}(canvas);
	})()`),
			"the styling canvas shows the authored color and offset shadow over transparency",
		)

		const child = <T = unknown>(expression: string) =>
			evalJs<T>(`(() => {
		const doc = document.querySelector("#webdvd-screen iframe:not([data-candidate])")?.contentDocument;
		return doc ? (${expression}) : null;
	})()`)
		const focused = (x: number, y: number) =>
			child<boolean>(
				`doc.querySelector("#overlay").getContext("2d").getImageData(${x}, ${y}, 1, 1).data[3] > 140`,
			)
		await change("#preview-engine", "webdvd")
		await until(() => focused(448, 181), "compiled disc opens in webdvd")
		await evalJs('document.querySelector("#webdvd-screen iframe").focus()')
		await key("ArrowDown")
		await until(() => focused(448, 251), "main menu focus")
		await key("Enter")
		await until(() => focused(48, 205), "scene selection focus")
		await key("ArrowRight")
		await until(
			() => focused(281, 220),
			"moved thumbnail receives compiled DVD focus",
		)
		await key("Enter")
		await until(
			() =>
				child(
					'doc.querySelector("#status").textContent === "Playing title 1, chapter 3" && !doc.querySelector("[data-action=subtitles]").disabled',
				),
			"retargeted chapter plays",
		)
		await key("s")
		await until(
			() => child(`${tealTest}(doc.querySelector("#title-subpicture"))`),
			"compiled DVD track has the edited style and offset shadow",
		)
		await capture("02-subtitle-editor-and-disc")
		await key("s")
		assert.equal(
			await child(`${tealTest}(doc.querySelector("#title-subpicture"))`),
			false,
		)
		const iso = await fetch(url + "/api/iso", {
			headers: { Range: "bytes=0-2047" },
		})
		assert.equal(iso.status, 206)
		await iso.body?.cancel()
		console.log(
			"PASS code-first assets, custom project font, structural primitive, adjacent frames, menu fine-tune, editable subtitle appearance, compiled chapter and styled subpicture, selectable track, title reuse, and ISO",
		)
	},
)
