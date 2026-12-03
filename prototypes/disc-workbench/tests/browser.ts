import assert from "node:assert/strict"
import { withChromium } from "./chromium.ts"

const [url, chromium, report] = process.argv.slice(2)
if (!url || !chromium || !report)
	throw new Error(
		"Usage: browser.ts <workspace-url> <chromium-path> <report-dir>",
	)
await withChromium(
	url,
	chromium,
	report,
	async ({
		cdp,
		evalJs,
		size,
		change,
		click,
		key,
		capture,
		until,
		status,
		exceptions,
	}) => {
		const rgb = async (x: number, y: number) =>
			evalJs(
				`Array.from(document.querySelector('#player').getContext('2d').getImageData(${x},${y},1,1).data).slice(0,3)`,
			) as Promise<[number, number, number]>
		const yellow = async (x: number, y: number) => {
			const [r, g, b] = await rgb(x, y)
			return r! > 220 && g! > 165 && b! < 160
		}
		await size(1400, 930)
		await cdp("Page.navigate", { url })
		await until(
			async () =>
				(await evalJs("document.querySelector('#player')?.dataset.title")) ===
					"0" && (await yellow(448, 181)),
			"authored main menu and first focus",
			25_000,
		)
		const initial = (await status()).playable
		assert.ok(initial)
		const art = await fetch(url + "/api/artwork?source=assets%2Flow-orbit.png")
		assert.equal(art.status, 200)
		assert.equal(art.headers.get("Content-Type"), "image/png")
		console.log("Initial", initial)
		assert.equal(
			await evalJs(
				"document.querySelector('main').getBoundingClientRect().width > 1060 && document.querySelector('#preview').getBoundingClientRect().left > 700",
			),
			true,
		)
		await evalJs("document.querySelector('#tv').focus()")
		await key("ArrowDown")
		await until(() => yellow(448, 251), "authored main menu focus moving down")
		await key("Enter")
		await until(() => yellow(48, 205), "scene menu after Enter")
		await key("ArrowRight")
		await until(() => yellow(265, 207), "second card focus")

		await size(780, 1100)
		assert.equal(
			await evalJs(
				"(() => { const a=document.querySelector('#editor').getBoundingClientRect(); const b=document.querySelector('#preview').getBoundingClientRect(); return a.left===b.left && b.top>a.top && b.width>500; })()",
			),
			true,
		)
		assert.equal(await yellow(265, 207), true)
		await capture("stacked")
		await size(412, 792)
		assert.equal(
			await evalJs(
				"getComputedStyle(document.querySelector('#preview')).display",
			),
			"none",
		)
		await click("#preview-tab")
		assert.equal(
			await evalJs(
				"getComputedStyle(document.querySelector('#editor')).display",
			),
			"none",
		)
		assert.equal(await yellow(265, 207), true)
		await capture("tabbed")
		await click("#editor-tab")
		await size(1400, 930)

		await change("#menu-select", "scenes")
		await change("#layer-select", "second")
		const point = await evalJs<[number, number, number, number]>(
			"(() => {const b = document.querySelector('#stage').getBoundingClientRect();return [b.x+340*b.width/720, b.y+220*b.height/480, b.width/720,b.height/480]})()",
		)
		await cdp("Input.dispatchMouseEvent", {
			type: "mousePressed",
			x: point[0],
			y: point[1],
			button: "left",
			buttons: 1,
			clickCount: 1,
		})
		await cdp("Input.dispatchMouseEvent", {
			type: "mouseMoved",
			x: point[0] + 16 * point[2],
			y: point[1] + 20 * point[3],
			button: "left",
			buttons: 1,
		})
		await cdp("Input.dispatchMouseEvent", {
			type: "mouseReleased",
			x: point[0] + 16 * point[2],
			y: point[1] + 20 * point[3],
			button: "left",
			clickCount: 1,
		})
		assert.equal(await evalJs("document.querySelector('#x').value"), "280")
		assert.equal(await evalJs("document.querySelector('#y').value"), "178")
		await click("#source-settings summary")
		await until(
			async () =>
				await evalJs("document.querySelector('#source-video').readyState >= 1"),
			"source video metadata",
		)
		await evalJs(
			"(() => {const scrub=document.querySelector('#scrub'); scrub.value='13'; scrub.dispatchEvent(new Event('input',{bubbles:true})); })()",
		)
		await click("#use-frame")
		await change("#layer-text", "02  Alternate scene")
		await change("#target", "chapter:night-transit")
		const updated = await until(async () => {
			const current = await status()
			if (
				current.stage === "Ready" &&
				current.playable?.build !== initial.build
			) {
				return current.playable
			}
		}, "published edit")
		assert.equal(updated.encoded, false)
		const source = await (await fetch(url + "/api/project")).json()
		const second = source.project.menus[1].layers[2]
		assert.deepEqual(second.box, { x: 280, y: 178, width: 192, height: 152 })
		const frameTimes = (await (
			await fetch(url + "/api/frames")
		).json()) as number[]
		assert.ok(Math.abs(frameTimes[second.still.frame]! - 13) < 0.04)
		assert.deepEqual(second.action, {
			kind: "chapter",
			chapter: "night-transit",
		})
		await until(() => yellow(448, 181), "new DVD begins on root menu")
		await evalJs("document.querySelector('#tv').focus()")
		await key("ArrowDown")
		await until(() => yellow(448, 251), "new main menu focus")
		await key("Enter")
		await until(() => yellow(48, 205), "new scenes")
		await key("ArrowRight")
		await until(() => yellow(281, 220), "real focus at moved card position")
		assert.equal(await yellow(265, 207), false)
		const card = await rgb(400, 221)
		assert.ok(
			card[2] > card[0],
			`Edited card shows the blue Night Transit frame, got ${card}`,
		)
		await capture("edited-side-by-side")
		await key("Enter")
		await until(
			async () =>
				(await evalJs("document.querySelector('#player').dataset.chapter")) ===
					"3" &&
				(await evalJs("document.querySelector('#player').dataset.title")) ===
					"1",
			"authored chapter 3 jump",
		)
		await click('[data-remote="subtitles"]')
		await until(
			async () =>
				await evalJs(
					"document.querySelector('[data-remote=subtitles]').getAttribute('aria-pressed') === 'true'",
				),
			"title subtitle selection",
		)
		await until(async () => {
			const [r, , b] = await rgb(600, 120)
			if (b < r + 15) return false
			return await evalJs(`(() => {
			const data = document.querySelector('#player').getContext('2d').getImageData(180,391,360,36).data;
			let light = 0;
			for (let i=0; i<data.length; i+=4) if(data[i]>145 && data[i+1]>140 && data[i+2]>115) light++;
			return light > 90;
		})()`)
		}, "white subtitle text visibly rendered over Night Transit by LibVLC")
		await capture("chapter-with-subtitles")
		await until(
			async () =>
				(await evalJs("document.querySelector('#player').dataset.title")) ===
					"0" && (await yellow(448, 181)),
			"title post-command returns to main menu",
			14_000,
		)
		await key("Enter")
		await until(
			async () =>
				(await evalJs("document.querySelector('#player').dataset.title")) ===
				"1",
			"main menu Play activates title",
		)
		await key("Escape")
		await until(
			async () =>
				(await evalJs("document.querySelector('#player').dataset.title")) ===
				"0",
			"root menu remote command",
		)

		await change("#out-point", "30")
		await until(
			async () => (await status()).stage === "Build failed",
			"invalid range triggers compiler error",
		)
		assert.equal((await status()).playable?.build, updated.build)
		await until(() => yellow(448, 181), "last playable menu remains visible")
		await change("#out-point", "17.5")
		await change("#in-point", "0.5")
		const trimmed = await until(async () => {
			const current = await status()
			if (
				current.stage === "Ready" &&
				current.playable?.build !== updated.build
			) {
				return current.playable
			}
		}, "valid playback range rebuild")
		assert.equal(trimmed.encoded, true)
		let audioBytes = 0
		let nonzeroAudio = false
		const audioAbort = new AbortController()
		const stream = (
			await fetch(url + "/api/preview", { signal: audioAbort.signal })
		).body!.getReader()
		const audioCheck = (async () => {
			let buffered: Buffer = Buffer.alloc(0)
			while (!nonzeroAudio) {
				const { done, value } = await stream.read()
				if (done) break
				buffered = Buffer.concat([buffered, value])
				while (buffered.length >= 5) {
					const length = buffered.readUInt32BE(1)
					if (buffered.length < 5 + length) break
					if (buffered[0] === 0x41) {
						audioBytes += length
						nonzeroAudio ||= buffered
							.subarray(5, 5 + length)
							.some((byte) => byte !== 0)
					}
					buffered = buffered.subarray(5 + length)
				}
			}
		})().catch(() => {})
		await until(() => yellow(448, 181), "trimmed disc root menu")
		await key("Enter")
		await until(
			async () => nonzeroAudio,
			"decoded non-silent DVD audio packets",
		)
		audioAbort.abort()
		await audioCheck
		assert.equal(
			(await fetch(url + "/api/iso", { headers: { Range: "bytes=0-2047" } }))
				.status,
			206,
		)
		assert.deepEqual(exceptions, [])
		console.log(
			"Edited",
			updated,
			"trimmed",
			trimmed,
			"decoded audio bytes",
			audioBytes,
		)
		console.log(
			"PASS side-by-side, stacked, tabs, pointer edit, source still, automatic build, cache hit, DVD focus, title jump, subtitles, automatic return, remote return, failed-build retention, range change, audio and ISO",
		)
	},
)
