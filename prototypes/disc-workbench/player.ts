import { spawn } from "node:child_process"
import { rename } from "node:fs/promises"
import type { ServerResponse } from "node:http"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import type { RemoteCommand } from "./project.ts"
import { run } from "./tools.ts"

const source = new URL("./player.c", import.meta.url)
const packetHeader = 5

export class Preview {
	private active: ReturnType<typeof spawn> | undefined
	private clients = new Set<ServerResponse>()
	private frame: Buffer | undefined
	private state: Buffer | undefined

	async mount(
		binary: string,
		disc: string,
		signal: AbortSignal,
		onExit: (message: string) => void,
	) {
		signal.throwIfAborted()
		const uri = pathToFileURL(disc).href.replace(/^file:/, "dvd:")
		const process = spawn(binary, [uri], { stdio: ["pipe", "pipe", "pipe"] })
		process.stdin.on("error", () => {})
		let remainder: Buffer = Buffer.alloc(0)
		let diagnostics = ""
		let state: Buffer | undefined
		let frame: Buffer | undefined
		let activate!: () => void
		let rejectStart!: (error: Error) => void
		const ready = new Promise<void>((resolve, reject) => {
			activate = resolve
			rejectStart = reject
		})
		const timeout = setTimeout(
			() =>
				rejectStart(
					new Error(
						`LibVLC did not render the authored disc. ${diagnostics.trim()}`,
					),
				),
			12_000,
		)
		const abort = () => rejectStart(new Error("Preview was superseded"))
		signal.addEventListener("abort", abort, { once: true })
		process.on("error", rejectStart)
		process.stderr.setEncoding("utf8").on("data", (chunk: string) => {
			diagnostics = (diagnostics + chunk).slice(-1800)
		})
		process.on("close", () => {
			const message = `LibVLC stopped. ${diagnostics.trim()}`.trim()
			rejectStart(new Error(message))
			if (this.active === process) {
				this.active = undefined
				onExit(message)
			}
		})
		process.stdout.on("data", (chunk: Buffer) => {
			remainder = remainder.length ? Buffer.concat([remainder, chunk]) : chunk
			while (remainder.length >= packetHeader) {
				const length = remainder.readUInt32BE(1)
				if (length > 1_000_000) {
					process.kill()
					break
				}
				if (remainder.length < packetHeader + length) break
				const packet = remainder.subarray(0, packetHeader + length)
				remainder = remainder.subarray(packet.length)
				switch (packet[0]) {
					case 0x56:
						frame = packet
						activate()
						break
					case 0x53:
						state = packet
						break
				}
				if (this.active !== process) continue
				this.frame = frame
				this.state = state
				this.broadcast(packet)
			}
		})
		try {
			await ready
			signal.throwIfAborted()
			const previous = this.active
			this.active = process
			this.frame = frame
			this.state = state
			previous?.kill()
			this.broadcast(Buffer.from([0x46, 0, 0, 0, 0]))
			if (frame) this.broadcast(frame)
			if (state) this.broadcast(state)
		} catch (error) {
			process.kill()
			throw error
		} finally {
			clearTimeout(timeout)
			signal.removeEventListener("abort", abort)
		}
	}

	private broadcast(packet: Buffer) {
		for (const client of this.clients) {
			if (client.writableLength < 450_000) client.write(packet)
			else client.destroy()
		}
	}

	connect(response: ServerResponse) {
		response.writeHead(200, {
			"Content-Type": "application/octet-stream",
			"Cache-Control": "no-store",
			"X-Accel-Buffering": "no",
		})
		response.flushHeaders()
		if (this.frame) response.write(this.frame)
		if (this.state) response.write(this.state)
		this.clients.add(response)
		response.once("close", () => this.clients.delete(response))
	}

	send(command: RemoteCommand) {
		if (!this.active?.stdin?.writable) return false
		this.active.stdin.write(`${command}\n`)
		return true
	}

	close() {
		const process = this.active
		this.active = undefined
		process?.kill()
		for (const client of this.clients) client.destroy()
	}
}

export async function nativePlayer(directory: string) {
	const binary = join(directory, "dvd-player")
	const temporary = `${binary}-${process.pid}`
	const flags = (
		await run("pkg-config", ["--cflags", "--libs", "libvlc", "libjpeg"])
	)
		.toString()
		.trim()
		.split(/\s+/)
	await run(
		"cc",
		[
			"-std=c11",
			"-Wall",
			"-Wextra",
			"-Werror",
			"-O2",
			"-pthread",
			"-x",
			"c",
			"-",
			...flags,
			"-o",
			temporary,
		],
		{ input: fileURLToPath(source) },
	)
	await rename(temporary, binary)
	return binary
}
