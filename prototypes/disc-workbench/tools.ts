import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { createReadStream } from "node:fs"
import { open, readFile, realpath, stat } from "node:fs/promises"
import { isAbsolute, relative, resolve, sep } from "node:path"

type RunOptions = {
	input?: string
	output?: string
	signal?: AbortSignal | undefined
	env?: NodeJS.ProcessEnv | undefined
	cwd?: string | undefined
}

export async function run(
	command: string,
	args: string[],
	options: RunOptions = {},
): Promise<Buffer> {
	options.signal?.throwIfAborted()
	const input =
		options.input === undefined ? undefined : await open(options.input, "r")
	try {
		const output =
			options.output === undefined ? undefined : await open(options.output, "w")
		try {
			return await new Promise<Buffer>((resolve, reject) => {
				const child = spawn(command, args, {
					signal: options.signal,
					env: options.env,
					cwd: options.cwd,
					stdio: [input?.fd ?? "ignore", output?.fd ?? "pipe", "pipe"],
				})
				const chunks: Buffer[] = []
				let diagnostics = ""
				let failure: Error | undefined
				child.once("error", (error) => {
					failure = error
				})
				child.stdout?.on("data", (chunk: Buffer) => chunks.push(chunk))
				child.stderr!.setEncoding("utf8").on("data", (chunk: string) => {
					diagnostics = (diagnostics + chunk).slice(-4000)
				})
				child.once("close", (code) => {
					if (failure)
						reject(
							new Error(`${command}: ${failure.message}`, { cause: failure }),
						)
					else if (code !== 0)
						reject(new Error(`${command} failed\n${diagnostics.trim()}`))
					else resolve(Buffer.concat(chunks))
				})
			})
		} finally {
			await output?.close()
		}
	} finally {
		await input?.close()
	}
}

export function ffmpeg(args: string[], signal?: AbortSignal, cwd?: string) {
	return run(
		"ffmpeg",
		[
			"-hide_banner",
			"-loglevel",
			"error",
			"-nostdin",
			"-y",
			"-filter_threads",
			"2",
			...args,
		],
		{ signal, cwd },
	)
}

export async function mediaPath(root: string, source: string) {
	const file = await realpath(resolve(root, source))
	const path = relative(root, file)
	if (
		!path ||
		isAbsolute(path) ||
		path === ".." ||
		path.startsWith(`..${sep}`)
	) {
		throw new Error(`Media must resolve inside the project: ${source}`)
	}
	return file
}

export async function digestFile(path: string, signal?: AbortSignal) {
	const hash = createHash("sha256")
	for await (const chunk of createReadStream(path, { signal }))
		hash.update(chunk)
	return hash.digest("hex")
}

export async function readArtwork(root: string, source: string) {
	const path = await mediaPath(root, source)
	const metadata = await stat(path)
	if (!metadata.isFile() || metadata.size > 16 * 1024 * 1024) {
		throw new Error(`Artwork must be a PNG or JPEG within 16 MiB: ${source}`)
	}
	const image = await readFile(path)
	if (image.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
		return { image, type: "image/png" }
	if (image.subarray(0, 3).toString("hex") === "ffd8ff")
		return { image, type: "image/jpeg" }
	throw new Error(`Could not read PNG or JPEG artwork: ${source}`)
}
