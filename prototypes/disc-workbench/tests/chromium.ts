import { spawn } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { setTimeout as sleep } from "node:timers/promises"

import type { WorkspaceStatus } from "../project.ts"

export async function withChromium<T>(
	url: string,
	chromium: string,
	report: string,
	test: (browser: Browser) => Promise<T>,
) {
	await mkdir(report, { recursive: true })
	const profile = await mkdtemp("/tmp/disc-chromium-")
	const browser = spawn(
		chromium,
		[
			"--headless",
			"--no-sandbox",
			"--disable-gpu",
			"--remote-debugging-port=0",
			`--user-data-dir=${profile}`,
			"about:blank",
		],
		{ stdio: "ignore" },
	)
	let browserError: Error | undefined
	browser.once("error", (error) => {
		browserError = error
	})
	let id = 0
	let ws: WebSocket | undefined
	const status = async (): Promise<WorkspaceStatus> => {
		const response = await fetch(url + "/api/status")
		if (!response.ok) throw new Error(`Workspace status: ${response.status}`)
		return response.json() as Promise<WorkspaceStatus>
	}
	async function until<T>(
		fn: () => Promise<T>,
		description: string,
		timeout = 16_000,
	) {
		const expires = Date.now() + timeout
		let last: T | undefined
		while (Date.now() < expires) {
			if (browserError) throw browserError
			try {
				last = await fn()
				if (last) return last
			} catch {}
			await sleep(80)
		}
		throw new Error(
			`Timed out verifying ${description}. Last value ${JSON.stringify(last)}. Workspace ${JSON.stringify(await status().catch(() => undefined))}`,
		)
	}
	try {
		const port = await until(
			async () =>
				(await readFile(`${profile}/DevToolsActivePort`, "utf8")).split(
					"\n",
				)[0],
			"Chromium port",
		)
		const target = await until(
			async () =>
				(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json())[0],
			"Chromium connection",
		)
		const socket = new WebSocket(target.webSocketDebuggerUrl)
		ws = socket
		await new Promise((resolve, reject) => {
			socket.onopen = resolve
			socket.onerror = reject
		})
		type Evaluation = { result: { value: unknown }; exceptionDetails?: unknown }
		type ProtocolResult = Evaluation & { data: string }
		type Reply = {
			id: number
			result: ProtocolResult
			error?: { message: string }
		}
		const pending = new Map<number, (data: Reply) => void>()
		const exceptions: string[] = []
		socket.onmessage = (e) => {
			const packet = JSON.parse(e.data)
			if (packet.method === "Runtime.exceptionThrown")
				exceptions.push(
					packet.params.exceptionDetails.exception?.description ??
						packet.params.exceptionDetails.text,
				)
			if (packet.id) {
				pending.get(packet.id)?.(packet)
				pending.delete(packet.id)
			}
		}
		const cdp = (method: string, params = {}) =>
			new Promise<ProtocolResult>((resolve, reject) => {
				const seq = ++id
				pending.set(seq, (packet) =>
					packet.error
						? reject(new Error(JSON.stringify(packet.error)))
						: resolve(packet.result),
				)
				socket.send(JSON.stringify({ id: seq, method, params }))
			})
		const evalJs = async <T = unknown>(expression: string) => {
			const { result, exceptionDetails } = await cdp("Runtime.evaluate", {
				expression,
				awaitPromise: true,
				returnByValue: true,
			})
			if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails))
			return result.value as T
		}
		const size = (width: number, height: number) =>
			cdp("Emulation.setDeviceMetricsOverride", {
				width,
				height,
				deviceScaleFactor: 1,
				mobile: false,
			})
		const change = (id: string, value: string) =>
			evalJs(
				`(() => { const field = document.querySelector(${JSON.stringify(id)}); field.value = ${JSON.stringify(value)}; field.dispatchEvent(new Event('change',{bubbles:true})); return field.value; })()`,
			)
		const click = (sel: string) =>
			evalJs(`document.querySelector(${JSON.stringify(sel)}).click()`)
		const key = async (key: string) => {
			await cdp("Input.dispatchKeyEvent", { type: "keyDown", key, code: key })
			await cdp("Input.dispatchKeyEvent", { type: "keyUp", key, code: key })
		}
		const capture = async (name: string) => {
			const { data } = await cdp("Page.captureScreenshot", {
				format: "png",
				captureBeyondViewport: false,
			})
			await writeFile(`${report}/${name}.png`, Buffer.from(data, "base64"))
		}
		await cdp("Runtime.enable")
		return await test({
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
		})
	} finally {
		ws?.close()
		await new Promise<void>((resolve) => {
			if (
				browser.exitCode !== null ||
				browser.signalCode !== null ||
				!browser.pid
			)
				return resolve()
			browser.once("exit", () => resolve())
			browser.kill()
		})
		await rm(profile, { recursive: true, force: true, maxRetries: 3 })
	}
}
type Browser = {
	cdp: (
		method: string,
		params?: object,
	) => Promise<{
		data: string
		result: { value: unknown }
		exceptionDetails?: unknown
	}>
	evalJs: <T = unknown>(expression: string) => Promise<T>
	size: (width: number, height: number) => Promise<unknown>
	change: (selector: string, value: string) => Promise<unknown>
	click: (selector: string) => Promise<unknown>
	key: (key: string) => Promise<void>
	capture: (name: string) => Promise<void>
	until: <T>(
		fn: () => Promise<T>,
		description: string,
		timeout?: number,
	) => Promise<NonNullable<T>>
	status: () => Promise<WorkspaceStatus>
	exceptions: string[]
}
