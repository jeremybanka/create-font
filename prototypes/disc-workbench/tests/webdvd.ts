import assert from "node:assert/strict"

import { withChromium } from "./chromium.ts"

const [url, chromium, report] = process.argv.slice(2)
if (!url || !chromium || !report)
	throw new Error(
		"Usage: webdvd.ts <workspace-url> <chromium-path> <report-dir>",
	)

await withChromium(
	url,
	chromium,
	report,
	async ({ cdp, evalJs, size, change, key, capture, until, status }) => {
		const child = <T = unknown>(expression: string) =>
			evalJs<T>(`(() => {
		const doc = document.querySelector("#webdvd-screen iframe:not(.webdvd-candidate)")?.contentDocument;
		if (!doc) return null;
		const video = doc.querySelector("#video");
		const overlay = doc.querySelector("#overlay");
		return ${expression};
	})()`)
		const alpha = async (x: number, y: number) =>
			child<number>(
				`overlay.getContext("2d").getImageData(${x}, ${y}, 1, 1).data[3]`,
			)
		const focus = async (x: number, y: number) => (await alpha(x, y)) > 140
		const transparent = async (x: number, y: number) => (await alpha(x, y)) < 20
		const frameBuild = () =>
			evalJs<string>('document.querySelector("#webdvd-screen").dataset.build')
		const frameText = () =>
			child<string>('doc.querySelector("#status")?.textContent')
		const stage = () => status().then(({ stage }) => stage)
		const frameUrl = () => child<string>("video.dataset.transcodeUrl")
		const focusFrame = () =>
			evalJs(
				'document.querySelector("#webdvd-screen iframe:not(.webdvd-candidate)").focus()',
			)

		await size(1400, 940)
		await cdp("Page.navigate", { url })
		await until(
			async () =>
				(await status()).stage === "Ready" &&
				(await evalJs('!document.querySelector("#engine-control").hidden')),
			"opt-in workbench ready",
		)
		await change("#preview-engine", "webdvd")
		const initial = (await status()).playable
		assert.ok(initial)
		const first = initial.build
		try {
			await until(
				async () => (await frameBuild()) === first,
				"WASM player opened the authored root menu",
			)
		} catch (error) {
			console.error(
				await evalJs('document.querySelector("#webdvd-info").textContent'),
			)
			throw error
		}
		assert.equal(await frameText(), "Menu")
		assert.equal(await focus(448, 181), true)
		assert.equal(
			await transparent(480, 180),
			true,
			"authored highlight is a border instead of a filled hitbox",
		)
		assert.match(await frameUrl(), /transcode-menu\/1/)
		await focusFrame()
		await key("ArrowDown")
		await until(() => focus(448, 251), "WASM arrow focus on Scene selection")
		assert.equal(await transparent(448, 181), true)
		await key("Enter")
		await until(
			() => focus(48, 205),
			"WASM Activate enters authored scene selection",
		)
		await key("ArrowRight")
		await until(
			() => focus(265, 207),
			"WASM right arrow selects the second scene",
		)
		await size(412, 792)
		await evalJs('document.querySelector("#preview-tab").click()')
		assert.equal(await focus(265, 207), true)
		await size(1400, 940)

		await change("#menu-select", "scenes")
		await change("#layer-select", "second")
		await change("#x", "280")
		await change("#y", "178")
		await change("#target", "chapter:night-transit")
		let retained = false
		let lostPrevious = false
		const edited = await until(async () => {
			const current = await status()
			if (current.stage !== "Ready") {
				lostPrevious ||= (await frameBuild()) !== first
				retained = true
				return undefined
			}
			if (current.playable?.build !== first) return current.playable
		}, "edited disc published")
		assert.equal(edited.encoded, false)
		assert.equal(lostPrevious, false)
		assert.equal(
			retained,
			true,
			"previous browser disc stayed visible while authoring",
		)
		await until(
			async () => (await frameBuild()) === edited.build,
			"played new revision after it rendered",
		)
		assert.equal(await focus(448, 181), true)
		await focusFrame()
		await key("ArrowDown")
		await until(() => focus(448, 251), "edited disc root focus")
		await key("Enter")
		await until(() => focus(48, 205), "edited disc scene selection")
		await key("ArrowRight")
		await until(() => focus(281, 220), "authored border at moved card position")
		assert.equal(await transparent(265, 207), true)
		await capture("webdvd-authored-focus")
		await key("Enter")
		await until(
			async () => (await frameText()) === "Playing title 1, chapter 3",
			"retargeted chapter playing in webdvd",
		)
		assert.match(await frameUrl(), /transcode\/1\?sector=\d+/)
		await until(
			() =>
				child<boolean>(`(() => {
		if (video.readyState < 2) return false;
		const frame = doc.createElement("canvas");
		const context = frame.getContext("2d");
		context.drawImage(video, 0, 0, 280, 155);
		const [r, , b] = context.getImageData(240, 31, 1, 1).data;
		return b > r + 15;
	})()`),
			"the decoded DVD video displays Night Transit",
		)
		const subtitleButton = 'doc.querySelector("[data-action=subtitles]")'
		const subtitleInk = () =>
			child<number>(`(() => {
			const canvas = doc.querySelector("#title-subpicture");
			const pixels = canvas.getContext("2d").getImageData(180, 390, 360, 44).data;
			let count = 0;
			for (let i = 0; i < pixels.length; i += 4) {
				if (pixels[i + 3] > 245 && pixels[i] > 160 && pixels[i + 1] > 155) count++;
			}
			return count;
		})()`)
		const subtitlePressed = () =>
			child<string>(`${subtitleButton}.getAttribute("aria-pressed")`)
		await until(
			() => child<boolean>(`${subtitleButton}?.disabled === false`),
			"compiled subtitle track is available in chapter 3",
		)
		assert.equal(await subtitlePressed(), "false")
		assert.equal(await subtitleInk(), 0)
		const segment = await child<{ source: string; at: number }>(
			"({ source: video.currentSrc, at: video.currentTime })",
		)
		await child(`${subtitleButton}.click()`)
		assert.equal(await subtitlePressed(), "true")
		await until(
			async () => (await subtitleInk()) > 90,
			"actual DVD subtitle bitmap over Night Transit",
		)
		await capture("webdvd-chapter-subtitles-on")
		await focusFrame()
		await key("s")
		await until(
			async () => (await subtitlePressed()) === "false",
			"keyboard turns subtitles off",
		)
		assert.equal(await subtitleInk(), 0)
		assert.equal(await child("video.currentSrc"), segment.source)
		assert.ok((await child<number>("video.currentTime")) > segment.at)
		await capture("webdvd-chapter-subtitles-off")
		await child(`${subtitleButton}.click()`)
		await until(
			async () => (await subtitleInk()) > 90,
			"same DVD cue is visible again when re-enabled",
		)
		assert.equal(await child("video.currentSrc"), segment.source)

		try {
			await until(
				async () => (await frameText()) === "Menu" && (await focus(448, 181)),
				"DVD title post-command returned to the root menu",
				17_000,
			)
		} catch (error) {
			console.error(
				await child(`({
				status: doc.querySelector("#status").textContent,
				position: video.currentTime, duration: video.duration, ended: video.ended
			})`),
			)
			throw error
		}
		await focusFrame()
		await key("Enter")
		await until(
			async () => (await frameText()) === "Playing title 1, chapter 1",
			"Play feature starts chapter 1",
		)
		await key("Escape")
		await until(
			async () => (await frameText()) === "Menu" && (await focus(448, 181)),
			"Root menu remote returned to root",
		)

		await change("#out-point", "30")
		await until(
			async () => (await stage()) === "Build failed",
			"invalid edit reported",
		)
		assert.equal(await frameBuild(), edited.build)
		assert.equal(await focus(448, 181), true)

		await change("#preview-engine", "libvlc")
		assert.equal(
			await evalJs('document.querySelector("#native-preview").hidden'),
			false,
		)
		await evalJs('document.querySelector("#tv").focus()')
		await key("Enter")
		await until(
			async () =>
				await evalJs('document.querySelector("#player").dataset.title === "1"'),
			"LibVLC fallback reached the title",
		)
		await evalJs('document.querySelector("[data-remote=subtitles]").click()')
		await until(
			async () =>
				await evalJs(
					'document.querySelector("[data-remote=subtitles]").getAttribute("aria-pressed") === "true"',
				),
			"LibVLC selectable subtitles from the same disc",
		)
		console.log(
			"PASS browser WASM menus, authored highlight pixels, arrows and Enter, retargeted chapter video, disc subtitle pixels on and off without reopening playback, title and remote return, revision replacement and retention, and LibVLC subtitle fallback",
		)
	},
)
