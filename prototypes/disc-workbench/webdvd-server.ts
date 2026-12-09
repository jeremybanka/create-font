import { createReadStream, createWriteStream } from "node:fs"
import {
	access,
	mkdir,
	mkdtemp,
	readdir,
	realpath,
	rename,
	rm,
	stat,
} from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import { join } from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"

import { ffmpeg } from "./tools.ts"
import { readTitleSubpictures } from "./webdvd/subpictures.ts"

const sectorSize = 2048
const discFile = /^(?:VIDEO_TS|VTS_\d{2}_0)\.(?:IFO|BUP)$/
const vobFile = /^(?:VIDEO_TS|VTS_\d{2}_[0-9])\.VOB$/
const menuFile = /^(?:VIDEO_TS|VTS_\d{2}_0)\.VOB$/

type SendFile = (
	request: IncomingMessage,
	response: ServerResponse,
	path: string,
	type: string,
) => Promise<unknown>

function reply(
	response: ServerResponse,
	status: number,
	body?: Buffer,
	type?: string,
) {
	response.writeHead(status, type ? { "Content-Type": type } : {})
	response.end(body)
}

function json(response: ServerResponse, data: unknown) {
	reply(response, 200, Buffer.from(JSON.stringify(data)), "application/json")
}

function integer(params: URLSearchParams, name: string, fallback: number) {
	const value = params.get(name)
	if (value === null) return fallback
	return /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
		? Number(value)
		: -1
}

function isNavigationSector(buffer: Buffer, start: number) {
	return (
		buffer.readUInt32BE(start) === 0x000001ba &&
		buffer.readUInt32BE(start + 0x26) === 0x000001bf &&
		buffer.readUInt32BE(start + 0x400) === 0x000001bf
	)
}

/** DVD navigation sectors contain both PCI and DSI private-stream packets. */
async function* navigationSectors(path: string) {
	let offset = 0
	let remaining: Buffer = Buffer.alloc(0)
	for await (const chunk of createReadStream(path, {
		highWaterMark: sectorSize * 128,
	})) {
		const buffer = remaining.length ? Buffer.concat([remaining, chunk]) : chunk
		let start = 0
		for (; start + sectorSize <= buffer.length; start += sectorSize, offset++) {
			if (!isNavigationSector(buffer, start)) continue
			const sector = Buffer.alloc(4 + sectorSize)
			sector.writeUInt32LE(offset)
			buffer.copy(sector, 4, start, start + sectorSize)
			yield sector
		}
		remaining = buffer.subarray(start)
	}
}

type Vob = { path: string; size: number }

async function* vobSlice(parts: Vob[], start: number, end: number) {
	let offset = 0
	for (const { path, size } of parts) {
		const first = Math.max(0, start - offset)
		const last = Math.min(size - 1, end - offset)
		if (first <= last)
			yield* createReadStream(path, { start: first, end: last })
		offset += size
		if (offset > end) break
	}
}

/** Resolve the playback segment's start to the first VOBU's PCI presentation clock. */
async function subtitleOrigin(parts: Vob[], sector: number) {
	const start = sector * sectorSize
	const chunks: Buffer[] = []
	for await (const chunk of vobSlice(parts, start, start + sectorSize - 1))
		chunks.push(chunk)
	const bytes = Buffer.concat(chunks)
	if (bytes.length !== sectorSize || !isNavigationSector(bytes, 0)) {
		throw new Error(
			"The title segment does not begin at a DVD navigation sector",
		)
	}
	return bytes.readUInt32BE(0x39)
}

export async function createWebDvd(
	distInput: string,
	revisions: string,
	sendFile: SendFile,
) {
	const dist = await realpath(distInput)
	await Promise.all(
		["index.html", "wasm/dvdnav.js", "wasm/dvdnav.wasm"].map((file) =>
			access(join(dist, file)),
		),
	)
	const published = new Set<string>()
	const pending = new Map<string, Promise<string>>()
	const subtitleTracks = new Map<
		string,
		ReturnType<typeof readTitleSubpictures>
	>()

	async function titleSubpictures(ifo: string, parts: Vob[], cache: string) {
		const existing = subtitleTracks.get(ifo)
		if (existing) return existing
		const track = (async () => {
			if (parts.length === 1) return readTitleSubpictures(ifo, parts[0]!.path)
			const directory = await mkdtemp(join(cache, "subpictures-"))
			try {
				const input = join(directory, "title.vob")
				const last = parts.reduce((sum, part) => sum + part.size, 0) - 1
				await pipeline(
					Readable.from(vobSlice(parts, 0, last)),
					createWriteStream(input),
				)
				return await readTitleSubpictures(ifo, input)
			} finally {
				await rm(directory, { recursive: true, force: true })
			}
		})()
		subtitleTracks.set(ifo, track)
		if (subtitleTracks.size > 12)
			subtitleTracks.delete(subtitleTracks.keys().next().value!)
		try {
			return await track
		} catch (error) {
			if (subtitleTracks.get(ifo) === track) subtitleTracks.delete(ifo)
			throw error
		}
	}

	async function transcode(
		destination: string,
		parts: Vob[],
		first: number,
		last: number,
	) {
		const existing = pending.get(destination)
		if (existing) return existing
		const task = (async () => {
			if (
				await access(destination).then(
					() => true,
					() => false,
				)
			)
				return destination
			const directory = await mkdtemp(`${destination}.`)
			try {
				const input = join(directory, "segment.vob")
				const output = join(directory, "segment.mp4")
				await pipeline(
					Readable.from(
						vobSlice(parts, first * sectorSize, (last + 1) * sectorSize - 1),
					),
					createWriteStream(input),
				)
				await ffmpeg([
					"-fflags",
					"+genpts+discardcorrupt",
					"-f",
					"mpeg",
					"-i",
					input,
					"-map",
					"0:v:0",
					"-map",
					"0:a:0",
					"-sn",
					"-vf",
					"scale=854:480,setsar=1",
					"-c:v",
					"libx264",
					"-profile:v",
					"high",
					"-level",
					"4.0",
					"-pix_fmt",
					"yuv420p",
					"-threads",
					"2",
					"-preset",
					"ultrafast",
					"-g",
					"15",
					"-c:a",
					"aac",
					"-ac",
					"2",
					"-ar",
					"48000",
					"-movflags",
					"+empty_moov+default_base_moof+frag_keyframe",
					output,
				])
				await rename(output, destination)
				return destination
			} finally {
				await rm(directory, { recursive: true, force: true })
			}
		})()
		pending.set(destination, task)
		try {
			return await task
		} finally {
			pending.delete(destination)
		}
	}

	async function route(
		request: IncomingMessage,
		response: ServerResponse,
		url: URL,
	) {
		const { pathname, searchParams } = url
		const asset =
			pathname === "/webdvd/"
				? ["index.html", "text/html; charset=utf-8"]
				: pathname === "/wasm/dvdnav.js"
					? ["wasm/dvdnav.js", "text/javascript"]
					: pathname === "/wasm/dvdnav.wasm"
						? ["wasm/dvdnav.wasm", "application/wasm"]
						: pathname.match(/^\/webdvd\/(assets\/[\w-]+\.(?:js|css))$/)?.[1]
		if (asset) {
			const [name, type] = Array.isArray(asset)
				? asset
				: [asset, asset.endsWith(".css") ? "text/css" : "text/javascript"]
			await sendFile(request, response, join(dist, name!), type!)
			return true
		}

		const match = pathname.match(
			/^\/api\/disc\/([\da-f-]+)\/([a-z-]+)(?:\/([\w.]+))?$/,
		)
		if (!match) return false
		const [, build, operation, argument = ""] = match
		if (!published.has(build!)) {
			reply(response, 404)
			return true
		}
		const output = join(revisions, build!)
		const folder = join(output, "disc", "VIDEO_TS")
		const path = join(folder, argument)
		const files = await readdir(folder)
		if (operation === "ifo-list")
			json(
				response,
				files.filter((file) => discFile.test(file)),
			)
		else if (operation === "vob-list")
			json(
				response,
				files.filter((file) => vobFile.test(file)),
			)
		else if (
			operation === "ifo" &&
			discFile.test(argument) &&
			files.includes(argument)
		) {
			await sendFile(request, response, path, "application/octet-stream")
		} else if (
			operation === "vob-size" &&
			vobFile.test(argument) &&
			files.includes(argument)
		) {
			json(response, { size: (await stat(path)).size })
		} else if (
			((operation === "menu-nav" && menuFile.test(argument)) ||
				(operation === "title-nav" &&
					vobFile.test(argument) &&
					!menuFile.test(argument))) &&
			files.includes(argument)
		) {
			response.writeHead(200, { "Content-Type": "application/octet-stream" })
			await pipeline(Readable.from(navigationSectors(path)), response)
		} else if (
			operation === "vob-range" &&
			vobFile.test(argument) &&
			files.includes(argument)
		) {
			const size = (await stat(path)).size
			const first = integer(searchParams, "start", -1)
			const last = Math.min(
				integer(searchParams, "end", -1),
				Math.floor(size / sectorSize) - 1,
			)
			if (first < 0 || first > last || last - first >= 8192)
				reply(response, 416)
			else {
				const bytes: Buffer[] = []
				for await (const data of vobSlice(
					[{ path, size }],
					first * sectorSize,
					(last + 1) * sectorSize - 1,
				))
					bytes.push(data)
				reply(response, 200, Buffer.concat(bytes), "application/octet-stream")
			}
		} else if (
			(operation === "transcode-menu" ||
				operation === "transcode" ||
				operation === "title-subtitles") &&
			/^\d{1,2}$/.test(argument)
		) {
			const isMenu = operation === "transcode-menu"
			const prefix = `VTS_${argument.padStart(2, "0")}_`
			const names = isMenu
				? [argument === "0" ? "VIDEO_TS.VOB" : `${prefix}0.VOB`]
				: files
						.filter(
							(file) =>
								vobFile.test(file) &&
								file.startsWith(prefix) &&
								!menuFile.test(file),
						)
						.sort()
			const parts = await Promise.all(
				names
					.filter((file) => files.includes(file))
					.map(async (file) => {
						const path = join(folder, file)
						return { path, size: (await stat(path)).size }
					}),
			)
			const total = Math.floor(
				parts.reduce((sum, part) => sum + part.size, 0) / sectorSize,
			)
			const first = integer(searchParams, "sector", 0)
			const last = Math.min(
				integer(searchParams, "lastSector", total - 1),
				total - 1,
			)
			if (!total || first < 0 || last < first)
				reply(response, !total ? 404 : 416)
			else {
				const cache = join(output, "webdvd")
				await mkdir(cache, { recursive: true })
				if (operation === "title-subtitles") {
					const [track, origin] = await Promise.all([
						titleSubpictures(join(folder, `${prefix}0.IFO`), parts, cache),
						subtitleOrigin(parts, first),
					])
					json(response, { origin, ...track })
					return true
				}
				const destination = join(
					cache,
					`${operation}-${argument}-${first}-${last}.mp4`,
				)
				await sendFile(
					request,
					response,
					await transcode(destination, parts, first, last),
					"video/mp4",
				)
			}
		} else reply(response, 404)
		return true
	}

	return { route, publish: (build: string) => published.add(build) }
}
