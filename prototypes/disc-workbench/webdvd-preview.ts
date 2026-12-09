type Frame = { build: string; element: HTMLIFrameElement; started: number }

const frameStyle = `
html, body { display: block; margin: 0; background: #151426; overflow: hidden; }
#app { padding: 0; margin: 0; max-width: none; gap: 6px; }
#app > .back-btn, #controls { display: none; }
#app > #player-container { width: 100%; max-width: none; aspect-ratio: 16 / 9; margin: 0; }
#app > #player-container video { width: 100%; height: 100%; display: block; }
#app > #remote { flex-flow: row wrap; justify-content: center; margin: 0; padding: 4px; gap: 8px; }
#remote .remote-nav button { width: 36px; height: 29px; }
`

function playable(frame: Frame) {
	const doc = frame.element.contentDocument
	const video = doc?.querySelector<HTMLVideoElement>("#video")
	const overlay = doc?.querySelector<HTMLCanvasElement>("#overlay")
	const error = doc?.querySelector("#disc-info")?.textContent
	if (error?.startsWith("Error:")) throw new Error(error)
	if (video?.error)
		throw new Error(
			video.error.message || "Could not decode the browser playback video",
		)
	if (!video || video.readyState < 2 || !overlay?.width) return false
	if (doc?.querySelector("#status")?.textContent !== "Menu") return false
	const pixels = overlay
		.getContext("2d")!
		.getImageData(0, 0, overlay.width, overlay.height).data
	for (let offset = 3; offset < pixels.length; offset += 4) {
		if (pixels[offset]) return true
	}
	return false
}

export function createWebDvdPreview() {
	const selector = document.querySelector<HTMLSelectElement>("#preview-engine")!
	const control = document.querySelector<HTMLElement>("#engine-control")!
	const badge = document.querySelector<HTMLElement>("#native-engine")!
	const native = document.querySelector<HTMLElement>("#native-preview")!
	const section = document.querySelector<HTMLElement>("#webdvd-preview")!
	const screen = document.querySelector<HTMLElement>("#webdvd-screen")!
	const info = document.querySelector<HTMLOutputElement>("#webdvd-info")!
	const subtitleNote =
		section.querySelector<HTMLParagraphElement>("#dvd-subtitle-note")!
	const stopSound = document.querySelector<HTMLButtonElement>("#sound")!

	let requested: string | undefined
	let active: Frame | undefined
	let candidate: Frame | undefined
	let failed: string | undefined

	function video(frame: Frame | undefined) {
		return frame?.element.contentDocument?.querySelector<HTMLVideoElement>(
			"#video",
		)
	}

	function load(build: string) {
		candidate?.element.remove()
		const element = document.createElement("iframe")
		element.src = `/webdvd/?authoredTitleNav=1#/disc/${encodeURIComponent(build)}`
		element.title = "webdvd DVD screen and remote"
		element.dataset.candidate = ""
		element.setAttribute("aria-hidden", "true")
		element.tabIndex = -1
		element.addEventListener(
			"load",
			() => {
				const doc = element.contentDocument
				if (!doc) return
				const style = doc.createElement("style")
				style.textContent = frameStyle
				doc.head.append(style)
				const app = doc.querySelector("#app")
				if (app) {
					const controls = () => {
						const video = app.querySelector<HTMLVideoElement>("#video")
						const inMenu = app.querySelector("#status")?.textContent === "Menu"
						if (video) video.controls = !inMenu
					}
					new MutationObserver(controls).observe(app, {
						childList: true,
						subtree: true,
					})
					controls()
				}
				doc.addEventListener("keydown", (event) => {
					if (event.key !== "Escape" && event.key !== "Home") return
					event.preventDefault()
					doc.querySelector<HTMLButtonElement>('[data-action="menu"]')?.click()
				})
			},
			{ once: true },
		)
		screen.append(element)
		candidate = { build, element, started: performance.now() }
	}

	function show() {
		const enabled = selector.value === "webdvd"
		const previous = video(active)
		if (previous) previous.muted = !enabled
		if (enabled && stopSound.getAttribute("aria-pressed") === "true")
			stopSound.click()
		native.hidden = enabled
		section.hidden = !enabled
		if (
			enabled &&
			requested &&
			requested !== active?.build &&
			requested !== candidate?.build
		) {
			failed = undefined
			load(requested)
		}
	}

	selector.addEventListener("change", show)

	return (available: boolean, build?: string) => {
		control.hidden = !available
		badge.hidden = available
		if (!available) return
		requested = build
		if (selector.value !== "webdvd") return
		if (
			build &&
			build !== active?.build &&
			build !== candidate?.build &&
			build !== failed
		)
			load(build)
		if (candidate) {
			try {
				if (playable(candidate)) {
					const containedFocus = document.activeElement === active?.element
					active?.element.remove()
					active = candidate
					candidate = undefined
					delete active.element.dataset.candidate
					active.element.removeAttribute("aria-hidden")
					active.element.tabIndex = 0
					screen.dataset.build = active.build
					const subtitleControl = active.element.contentDocument?.querySelector(
						'[data-action="subtitles"]',
					)
					subtitleNote.textContent = subtitleControl
						? "Press S to toggle DVD subtitles during title playback."
						: "Rebuild the local webdvd bundle with the subtitle patch or choose LibVLC."
					subtitleNote.hidden = false
					if (containedFocus) active.element.focus()
				} else if (performance.now() - candidate.started > 16_000) {
					throw new Error(
						"webdvd did not open the new disc. Choose LibVLC to play this revision.",
					)
				}
			} catch (cause) {
				failed = candidate?.build
				candidate?.element.remove()
				candidate = undefined
				info.textContent =
					cause instanceof Error ? cause.message : String(cause)
			}
		}
		if (failed) return
		const revision = active?.build.slice(0, 6)
		const state =
			active?.element.contentDocument?.querySelector("#status")?.textContent
		const text = candidate
			? revision
				? `Build ${revision} · opening new disc`
				: "Opening disc in webdvd"
			: revision
				? [state, `Build ${revision}`].filter(Boolean).join(" · ")
				: "Waiting for the first playable disc"
		if (info.textContent !== text) info.textContent = text
	}
}
