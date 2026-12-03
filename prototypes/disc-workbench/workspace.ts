import { createHash, randomUUID } from "node:crypto"
import { createReadStream, watch } from "node:fs"
import {
	mkdir,
	mkdtemp,
	readFile,
	rename,
	rm,
	stat,
	writeFile,
} from "node:fs/promises"
import { createServer } from "node:http"
import type { IncomingMessage, ServerResponse } from "node:http"
import { stripTypeScriptTypes } from "node:module"
import { tmpdir } from "node:os"
import { basename, extname, join } from "node:path"

import { frameTimes, projectFont, sourceStill } from "./authoring-media.ts"
import { compileDisc } from "./compile.ts"
import { nativePlayer, Preview } from "./player.ts"
import {
	defaultSubtitleStyle,
	remoteCommands,
	validateProject,
} from "./project.ts"
import type {
	Project,
	RemoteCommand,
	Still,
	WorkspaceStatus,
} from "./project.ts"
import { parseCues, subtitleBitmap } from "./subtitle-authoring.ts"
import { mediaPath, readArtwork } from "./tools.ts"

import { createWebDvd } from "./webdvd-server.ts"

const staticFiles = new Map([
	["/", ["index.html", "text/html; charset=utf-8"]],
	["/style.css", ["style.css", "text/css; charset=utf-8"]],
	["/editor.ts", ["editor.ts", "text/javascript; charset=utf-8"]],
	["/remote.ts", ["remote.ts", "text/javascript; charset=utf-8"]],
	[
		"/webdvd-preview.ts",
		["webdvd-preview.ts", "text/javascript; charset=utf-8"],
	],
	["/project.ts", ["project.ts", "text/javascript; charset=utf-8"]],
])
const hash = (text: string) => createHash("sha256").update(text).digest("hex")
const message = (error: unknown) =>
	error instanceof Error ? error.message : String(error)
class RequestError extends Error {
	readonly code: number
	constructor(code: number, text: string) {
		super(text)
		this.code = code
	}
}

async function payload(request: IncomingMessage): Promise<unknown> {
	if (request.headers["content-type"] !== "application/json")
		throw new RequestError(415, "Send application/json")
	if (
		request.headers.origin !== undefined &&
		new URL(request.headers.origin).host !== request.headers.host
	) {
		throw new RequestError(403, "Open the workspace on its own origin")
	}
	const chunks: Buffer[] = []
	let size = 0
	for await (const chunk of request) {
		size += chunk.length
		if (size > 512_000)
			throw new RequestError(413, "Source document is too large")
		chunks.push(chunk)
	}
	try {
		return JSON.parse(Buffer.concat(chunks).toString())
	} catch {
		throw new RequestError(400, "Invalid JSON")
	}
}

function json(response: ServerResponse, value: unknown, code = 200) {
	response.writeHead(code, {
		"Content-Type": "application/json",
		"Cache-Control": "no-store",
	})
	response.end(JSON.stringify(value))
}

async function sendFile(
	request: IncomingMessage,
	response: ServerResponse,
	path: string,
	type: string,
	download?: string,
) {
	const { size } = await stat(path)
	const range = request.headers.range
	const headers: Record<string, string | number> = {
		"Content-Type": type,
		"Accept-Ranges": "bytes",
		"Cache-Control": "no-store",
	}
	if (download)
		headers["Content-Disposition"] = `attachment; filename="${download}"`
	let start = 0
	let end = size - 1
	if (range) {
		const match = /^bytes=(\d*)-(\d*)$/.exec(range)
		if (match?.[1]) start = Number(match[1])
		else if (match?.[2]) start = Math.max(0, size - Number(match[2]))
		if (match?.[1] && match[2]) end = Math.min(end, Number(match[2]))
		if (!match || (!match[1] && !match[2]) || start > end) {
			response.writeHead(416, { "Content-Range": `bytes */${size}` }).end()
			return
		}
		headers["Content-Range"] = `bytes ${start}-${end}/${size}`
	}
	headers["Content-Length"] = end - start + 1
	response.writeHead(range ? 206 : 200, headers)
	if (request.method === "HEAD" || !size) return response.end()
	const stream = createReadStream(path, { start, end })
	response.once("close", () => stream.destroy())
	stream.on("error", () => response.destroy()).pipe(response)
}

export async function serve(root: string, artifacts: string, port: number) {
	if (artifacts === root || artifacts.startsWith(`${root}/`)) {
		throw new Error("Choose an artifact directory outside the source project")
	}
	await mkdir(artifacts, { recursive: true })
	const builds = join(artifacts, "revisions")
	await mkdir(builds, { recursive: true })
	const webDvd = process.env.DISC_WEBDVD_DIST
		? await createWebDvd(process.env.DISC_WEBDVD_DIST, builds, sendFile)
		: undefined
	const binary = await nativePlayer(artifacts)
	const source = join(root, "disc.json")
	const preview = new Preview()
	const status: WorkspaceStatus = {
		revision: null,
		playable: null,
		stage: "Reading source",
	}
	let cacheSource: { revision: string; project: Project } | undefined
	let queued: ReturnType<typeof setTimeout> | undefined
	let active: AbortController | undefined
	let pendingSave = Promise.resolve()
	let knownSource: string | undefined

	async function readProject() {
		const content = await readFile(source, "utf8")
		const revision = hash(content)
		if (cacheSource?.revision !== revision) {
			cacheSource = { revision, project: validateProject(JSON.parse(content)) }
		}
		return cacheSource
	}

	function schedule() {
		active?.abort()
		clearTimeout(queued)
		status.stage = "Queued"
		delete status.error
		queued = setTimeout(() => {
			void rebuild()
		}, 180)
	}

	async function rebuild() {
		const controller = new AbortController()
		active = controller
		const { signal } = controller
		const build = randomUUID()
		const destination = join(builds, build)
		let published = false
		try {
			const { revision, project } = await readProject()
			signal.throwIfAborted()
			status.revision = revision
			const output = await compileDisc({
				root,
				project,
				destination,
				cache: join(artifacts, "cache"),
				signal,
				progress: ({ stage, encoded }) => {
					if (!signal.aborted)
						status.stage =
							encoded === false ? `${stage} · reusing title` : stage
				},
			})
			await preview.mount(binary, output.disc, signal, (error) => {
				status.playerError = error
			})
			published = true
			webDvd?.publish(build)
			status.playable = { revision, build, encoded: output.encoded }
			status.stage = "Ready"
			delete status.playerError
		} catch (error) {
			if (!signal.aborted) {
				status.stage = "Build failed"
				status.error = message(error)
			}
		} finally {
			if (!published) await rm(destination, { recursive: true, force: true })
			if (active === controller) active = undefined
		}
	}

	const stills = new Map<string, Promise<Buffer>>()
	let indexedSource: { key: string; frames: Promise<number[]> } | undefined
	const server = createServer((request, response) => {
		void route(request, response).catch((error) => {
			if (response.headersSent) response.destroy()
			else
				json(
					response,
					{ error: message(error) },
					error instanceof RequestError ? error.code : 500,
				)
		})
	})

	async function route(request: IncomingMessage, response: ServerResponse) {
		const url = new URL(request.url ?? "/", "http://localhost")
		const { pathname, searchParams } = url
		const method = request.method
		if (method === "GET" || method === "HEAD") {
			if (
				webDvd &&
				(pathname === "/webdvd/title-navigation.patch" ||
					pathname === "/webdvd/title-subtitles.patch")
			) {
				const patch = await readFile(new URL(`.${pathname}`, import.meta.url))
				response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" })
				return response.end(patch)
			}
			if (webDvd && (await webDvd.route(request, response, url))) return
			const file = staticFiles.get(pathname)
			if (file) {
				const [name, type] = file as [string, string]
				const content = await readFile(new URL(name, import.meta.url), "utf8")
				response.writeHead(200, {
					"Content-Type": type,
					"Cache-Control": "no-store",
				})
				return response.end(
					name.endsWith(".ts") ? stripTypeScriptTypes(content) : content,
				)
			}
			if (pathname === "/api/project")
				return json(response, await readProject())
			if (pathname === "/api/status")
				return json(response, {
					...status,
					...(webDvd ? { webDvd: true } : {}),
				})
			if (pathname === "/api/preview" && method === "GET")
				return preview.connect(response)
			if (pathname === "/api/iso" && status.playable) {
				return sendFile(
					request,
					response,
					join(builds, status.playable.build, "disc.iso"),
					"application/x-iso9660-image",
					"disc.iso",
				)
			}
			if (pathname === "/api/artwork") {
				const { project } = await readProject()
				const source = searchParams.get("source")
				if (
					!source ||
					!project.menus.some(({ layers }) =>
						layers.some(
							(layer) => layer.kind === "art" && layer.source === source,
						),
					)
				) {
					throw new RequestError(
						404,
						"Artwork is not referenced by this project",
					)
				}
				const { image, type } = await readArtwork(root, source)
				response.writeHead(200, {
					"Content-Type": type,
					"Cache-Control": "no-cache",
				})
				return response.end(image)
			}
			if (pathname === "/api/font") {
				const { project } = await readProject()
				const font = project.fonts?.find(
					({ id }) => id === searchParams.get("id"),
				)
				if (!font) throw new RequestError(404, "Unknown project font")
				return sendFile(
					request,
					response,
					await mediaPath(root, font.source),
					extname(font.source).toLowerCase() === ".otf"
						? "font/otf"
						: "font/ttf",
				)
			}
			if (pathname === "/api/cues" || pathname === "/api/subtitle-bitmap") {
				const { project } = await readProject()
				const track = project.title.subtitles
				const cues = parseCues(
					await readFile(await mediaPath(root, track.source), "utf8"),
				)
				if (pathname === "/api/cues") return json(response, cues)
				const raw = searchParams.get("cue")
				const cue =
					raw !== null && /^\d+$/.test(raw) ? cues[Number(raw)] : undefined
				if (!cue) throw new RequestError(404, "Unknown subtitle cue")
				const directory = await mkdtemp(
					join(tmpdir(), "disc-subtitle-preview-"),
				)
				try {
					const style = track.style ?? defaultSubtitleStyle
					const declared = project.fonts?.find(({ id }) => id === style.font)
					const font = declared ? await projectFont(root, declared) : undefined
					try {
						const bitmap = await subtitleBitmap(directory, cue, style, font)
						response.writeHead(200, {
							"Content-Type": "image/png",
							"Cache-Control": "no-store",
						})
						return response.end(bitmap)
					} finally {
						await font?.close()
					}
				} finally {
					await rm(directory, { recursive: true, force: true })
				}
			}
			if (
				pathname === "/api/source" ||
				pathname === "/api/still" ||
				pathname === "/api/frames"
			) {
				const { project } = await readProject()
				const media = await mediaPath(root, project.title.source)
				if (pathname === "/api/source")
					return sendFile(request, response, media, "video/mp4")
				const { mtimeMs, size } = await stat(media)
				const sourceKey = JSON.stringify([media, mtimeMs, size])
				if (pathname === "/api/frames") {
					if (indexedSource?.key !== sourceKey) {
						const pending = { key: sourceKey, frames: frameTimes(media) }
						indexedSource = pending
						void pending.frames.catch(() => {
							if (indexedSource === pending) indexedSource = undefined
						})
					}
					return json(response, await indexedSource.frames)
				}
				const frameNumber = searchParams.get("frame")
				const at = searchParams.get("at")
				let still: Still
				if (
					frameNumber !== null &&
					/^\d{1,8}$/.test(frameNumber) &&
					Number(frameNumber) <= 10_000_000
				) {
					still = { frame: Number(frameNumber) }
				} else if (
					frameNumber === null &&
					at !== null &&
					Number.isFinite(Number(at)) &&
					Number(at) >= 0 &&
					Number(at) <= 86400
				) {
					still = Number(at)
				} else throw new RequestError(400, "Invalid still position")
				const key = JSON.stringify([sourceKey, still])
				let frame = stills.get(key)
				if (!frame) {
					frame = sourceStill(media, still)
					stills.set(key, frame)
					void frame.catch(() => stills.delete(key))
					if (stills.size > 36) stills.delete(stills.keys().next().value!)
				}
				const jpeg = await frame
				if (!jpeg.length)
					throw new RequestError(404, "No frame at this position")
				response.writeHead(200, {
					"Content-Type": "image/jpeg",
					"Cache-Control": "no-cache",
				})
				return response.end(jpeg)
			}
		}

		if (method === "PUT" && pathname === "/api/project") {
			const input = (await payload(request)) as {
				revision?: unknown
				project?: unknown
			} | null
			const save = async () => {
				const current = await readProject()
				if (input?.revision !== current.revision)
					throw new RequestError(
						409,
						"The source changed on disk. Reload before editing again.",
					)
				let project: Project
				try {
					project = validateProject(input.project)
				} catch (error) {
					throw new RequestError(422, message(error))
				}
				const content = `${JSON.stringify(project, null, "\t")}\n`
				const revision = hash(content)
				if (revision !== current.revision) {
					const staging = join(root, `.disc-${randomUUID()}.tmp`)
					try {
						await writeFile(staging, content, { flag: "wx" })
						if (hash(await readFile(source, "utf8")) !== current.revision) {
							throw new RequestError(
								409,
								"The source changed while saving. Reload the project.",
							)
						}
						await rename(staging, source)
					} finally {
						await rm(staging, { force: true })
					}
					knownSource = revision
					cacheSource = { revision, project }
					status.revision = revision
					schedule()
				}
				return { revision, project }
			}
			const result = pendingSave.then(save)
			pendingSave = result.then(
				() => {},
				() => {},
			)
			return json(response, await result)
		}
		if (method === "POST" && pathname === "/api/remote") {
			const input = await payload(request)
			if (!remoteCommands.includes(input as RemoteCommand))
				throw new RequestError(400, "Unknown DVD remote command")
			if (!preview.send(input as RemoteCommand))
				throw new RequestError(409, "Waiting for a playable DVD")
			response.writeHead(204).end()
			return
		}
		throw new RequestError(404, "Route not found")
	}

	try {
		knownSource = (await readProject()).revision
	} catch {
		/* The initial build reports invalid source. */
	}
	const watcher = watch(root, { recursive: true }, (_, path) => {
		if (!path || basename(path).startsWith(".")) return
		if (path === "disc.json") {
			void readFile(source, "utf8").then((value) => {
				const revision = hash(value)
				if (revision === knownSource) return
				knownSource = revision
				status.revision = revision
				schedule()
			}, schedule)
			return
		}
		const title = cacheSource?.project.title
		const artworkChanged = cacheSource?.project.menus.some(({ layers }) =>
			layers.some((layer) => layer.kind === "art" && layer.source === path),
		)
		if (
			path === title?.source ||
			path === title?.subtitles.source ||
			cacheSource?.project.fonts?.some((font) => font.source === path) ||
			artworkChanged
		)
			schedule()
	})
	server.once("close", () => {
		watcher.close()
		clearTimeout(queued)
		active?.abort()
		preview.close()
	})
	for (const signal of ["SIGINT", "SIGTERM"] as const) {
		process.once(signal, () => {
			preview.close()
			server.close()
		})
	}
	await new Promise<void>((resolve, reject) => {
		server.once("error", (error) => {
			watcher.close()
			reject(error)
		})
		server.listen(port, "127.0.0.1", () => {
			console.log(
				`Disc workspace at http://127.0.0.1:${(server.address() as { port: number }).port}`,
			)
			resolve()
		})
	})
	schedule()
}
