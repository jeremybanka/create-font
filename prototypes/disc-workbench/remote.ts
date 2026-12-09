import { remoteCommands } from "./project.ts"
import type { RemoteCommand } from "./project.ts"

const keyboard: Record<string, RemoteCommand> = {
	ArrowUp: "up",
	ArrowDown: "down",
	ArrowLeft: "left",
	ArrowRight: "right",
	Enter: "enter",
	Escape: "menu",
	Home: "menu",
	PageUp: "previous",
	PageDown: "next",
	s: "subtitles",
}

export function startRemote() {
	const tv = document.querySelector<HTMLElement>("#tv")!
	const canvas = document.querySelector<HTMLCanvasElement>("#player")!
	const context = canvas.getContext("2d")!
	const remote = document.querySelector<HTMLElement>("#remote")!
	const output = document.querySelector<HTMLOutputElement>("#player-state")!
	const subtitles = remote.querySelector<HTMLButtonElement>(
		'[data-remote="subtitles"]',
	)!
	const sound = document.querySelector<HTMLButtonElement>("#sound")!
	const waiting = document.querySelector<HTMLElement>("#waiting")!
	const error = document.querySelector<HTMLOutputElement>("#player-error")!
	let audio: AudioContext | undefined
	let cursor = 0
	let audioEnabled = false
	let streamError: string | undefined
	let playerError: string | undefined
	const sources = new Set<AudioBufferSourceNode>()
	let busyPainting = false
	let latestFrame: Uint8Array<ArrayBuffer> | undefined
	let remoteQueue = Promise.resolve()

	function showError() {
		error.textContent = playerError ?? streamError ?? ""
		error.hidden = !error.textContent
	}

	function flush() {
		for (const source of sources) source.stop()
		sources.clear()
		cursor = 0
	}

	async function paint() {
		busyPainting = true
		try {
			while (latestFrame) {
				const frame = latestFrame
				latestFrame = undefined
				const bitmap = await createImageBitmap(
					new Blob([frame], { type: "image/jpeg" }),
				)
				context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
				bitmap.close()
				waiting.hidden = true
			}
		} finally {
			busyPainting = false
		}
	}

	function play(samples: Uint8Array<ArrayBuffer>) {
		if (!audioEnabled || audio?.state !== "running" || samples.length < 4)
			return
		const frames = Math.floor(samples.length / 4)
		const data = new DataView(
			samples.buffer,
			samples.byteOffset,
			samples.byteLength,
		)
		const buffer = audio.createBuffer(2, frames, 48_000)
		for (let channel = 0; channel < 2; channel++) {
			const destination = buffer.getChannelData(channel)
			for (let frame = 0; frame < frames; frame++) {
				destination[frame] =
					data.getInt16(frame * 4 + channel * 2, true) / 32768
			}
		}
		if (cursor > audio.currentTime + 0.35) flush()
		const source = audio.createBufferSource()
		source.buffer = buffer
		source.connect(audio.destination)
		source.onended = () => {
			sources.delete(source)
			source.disconnect()
		}
		sources.add(source)
		cursor = Math.max(cursor, audio.currentTime + 0.04)
		source.start(cursor)
		cursor += buffer.duration
	}

	function packet(kind: number, payload: Uint8Array<ArrayBuffer>) {
		switch (kind) {
			case 0x56:
				latestFrame = payload
				if (!busyPainting)
					void paint().catch((cause) => {
						streamError = String(cause)
						showError()
					})
				break
			case 0x41:
				play(payload)
				break
			case 0x46:
				flush()
				break
			case 0x53: {
				const state = JSON.parse(new TextDecoder().decode(payload)) as {
					title: number
					chapter: number
					subtitles: boolean
				}
				output.textContent =
					state.title > 0
						? `Title ${state.title} · Chapter ${state.chapter + 1}`
						: state.title === 0
							? "DVD menu"
							: "Opening disc"
				subtitles.setAttribute("aria-pressed", String(state.subtitles))
				canvas.dataset.title = String(state.title)
				canvas.dataset.chapter = String(state.chapter + 1)
				break
			}
		}
	}

	async function connect() {
		try {
			const response = await fetch("/api/preview")
			if (!response.ok || !response.body)
				throw new Error("Could not connect to the DVD player.")
			streamError = undefined
			showError()
			const reader = response.body.getReader()
			let remaining = new Uint8Array()
			while (true) {
				const { done, value } = await reader.read()
				if (done) break
				const bytes = new Uint8Array(remaining.length + value.length)
				bytes.set(remaining)
				bytes.set(value, remaining.length)
				const view = new DataView(bytes.buffer)
				let at = 0
				while (bytes.length - at >= 5) {
					const length = view.getUint32(at + 1)
					if (length > 1_000_000) throw new Error("Invalid DVD player packet")
					const end = at + length + 5
					if (end > bytes.length) break
					packet(bytes[at]!, bytes.subarray(at + 5, end))
					at = end
				}
				remaining = bytes.subarray(at)
			}
		} catch (cause) {
			streamError = cause instanceof Error ? cause.message : String(cause)
			showError()
		} finally {
			flush()
			window.setTimeout(() => {
				void connect()
			}, 650)
		}
	}

	function send(command: RemoteCommand) {
		remoteQueue = remoteQueue
			.then(async () => {
				const response = await fetch("/api/remote", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(command),
				})
				if (!response.ok) throw new Error((await response.json()).error)
				streamError = undefined
				showError()
			})
			.catch((cause) => {
				streamError = String(cause)
				showError()
			})
	}

	sound.addEventListener("click", () => {
		audioEnabled = !audioEnabled
		sound.setAttribute("aria-pressed", String(audioEnabled))
		sound.textContent = audioEnabled ? "Sound on" : "Sound off"
		if (audioEnabled) {
			audio ??= new AudioContext()
			void audio.resume()
		} else flush()
	})
	remote.addEventListener("click", (event) => {
		const button = (event.target as Element).closest<HTMLElement>(
			"[data-remote]",
		)
		const command = button?.dataset.remote as RemoteCommand
		if (remoteCommands.includes(command)) send(command)
	})
	tv.addEventListener("keydown", (event) => {
		const command = keyboard[event.key]
		if (command && !event.altKey && !event.ctrlKey && !event.metaKey) {
			event.preventDefault()
			send(command)
		}
	})
	void connect()
	return {
		report: (message?: string) => {
			playerError = message
			showError()
		},
	}
}
